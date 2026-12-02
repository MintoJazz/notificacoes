# Serviço de notificações multicanal — Ports and Adapters

API que envia notificações para contatos por vários canais:

| Canal      | O que acontece de verdade                                                                 |
| ---------- | ----------------------------------------------------------------------------------------- |
| `fake`     | A mensagem vai para uma caixa de entrada em memória (`GET /fake-inbox/:id`).              |
| `sms`      | Imprime no console e falha aleatoriamente (`SMS_FAILURE_RATE` no `.env`).                  |
| `email`    | Imprime no console um "e-mail". Com `EMAIL_PROVIDER=ethereal`, envia via SMTP de verdade (Ethereal). |
| `whatsapp` | **Canal novo (Etapa 9)**, simulado. Desligado por padrão; ative com `CHANNELS`.            |

O projeto começou como um único arquivo (`src/index.ts`, preservado no commit `1752308`), com configuração, banco, regras de negócio, provedores e rotas HTTP misturados. Ele foi refatorado para **arquitetura hexagonal (Ports and Adapters)** sem mudar o contrato da API. As poucas exceções são intencionais (correções de bugs do original) e estão listadas em [Divergências](#regras-de-negócio-e-divergências-do-original).

---

## Como rodar

```bash
cp .env.example .env
npm install
npm run prisma:migrate     # cria o banco SQLite (dev.db)
npm run dev                # HTTP em http://localhost:3007 (Prisma + SQLite)
npm test                   # unit + integração + e2e
```

| Comando / variável                       | Efeito                                                                 |
| ---------------------------------------- | ---------------------------------------------------------------------- |
| `npm run dev:memory`                     | Sobe a API só com repositórios em memória (o Prisma nem é carregado).  |
| `npm run cli -- <comando>`               | Adaptador CLI (veja [Etapa 9](#etapa-9--provas-da-arquitetura)).        |
| `CHANNELS=fake,sms,email,whatsapp`       | Escolhe os canais ativos. Padrão: `fake,sms,email` (contrato original). |
| `EMAIL_PROVIDER=ethereal`                | Troca o e-mail simulado pelo envio SMTP real via Nodemailer/Ethereal.  |
| `STORAGE_MODE=memory`                    | Repositórios em memória em vez de Prisma.                              |
| `SMS_FAILURE_RATE=0..1`                  | Probabilidade de o SMS simulado falhar.                                |

As requisições de exemplo estão em [`test.http`](test.http).

## A API

| Método | Rota                          | Descrição                                                     |
| ------ | ----------------------------- | ------------------------------------------------------------- |
| POST   | `/contacts`                   | Cria contato (`name`, `email?`, `phone?`, `optOut?`)          |
| GET    | `/contacts`                   | Lista contatos                                                |
| GET    | `/contacts/:id`               | Detalhe de um contato                                         |
| POST   | `/notifications`              | Envia (`contactId`, `channels[]`, `message`, `subject?`)      |
| GET    | `/notifications`              | Lista, com filtros `?status=`, `?channel=`, `?contactId=`     |
| GET    | `/notifications/:id`          | Detalhe de uma notificação                                    |
| POST   | `/notifications/:id/retry`    | Reenvia uma notificação que falhou                            |
| GET    | `/fake-inbox/:contactId`      | Mensagens recebidas pelo canal `fake`                         |

Erros → status (traduzidos em um único lugar, [`error-handler.ts`](src/adapters/http/error-handler.ts)): `ValidationError` 400, `NotFoundError` 404, `ConflictError` 409, `ChannelPolicyError` 422, `RateLimitError` 429, provedor falhou no retry 502, qualquer outro erro 500 com a mensagem genérica `erro interno do servidor`.

---

## Arquitetura

```mermaid
flowchart LR
  subgraph Primarios["Adaptadores primários (driving)"]
    HTTP["HTTP / Express<br/>adapters/http"]
    CLI["CLI<br/>adapters/cli"]
  end

  subgraph Hexagono["Hexágono"]
    subgraph App["Aplicação"]
      UC["Casos de uso (portas de entrada)<br/>CreateContact · ListContacts · GetContact<br/>SendNotification · RetryNotification<br/>ListNotifications · GetNotification · GetFakeInbox"]
      DEL["NotificationDeliverer<br/>(regra única de envio/reenvio)"]
      PORTS["Portas de saída<br/>ContactRepository · NotificationRepository<br/>NotificationSender · FakeInbox · Clock · IdGenerator"]
    end
    subgraph Dom["Domínio"]
      ENT["Contact · Notification<br/>transições puras, rate limit, retry"]
      POL["ChannelPolicy por canal<br/>Fake · Sms · Email · WhatsApp"]
      ERR["DomainError<br/>Validation · NotFound · Conflict<br/>ChannelPolicy · RateLimit"]
    end
  end

  subgraph Secundarios["Adaptadores secundários (driven)"]
    PRISMA["Prisma + SQLite<br/>persistence/prisma"]
    MEM["Em memória<br/>persistence/memory"]
    SND["Senders<br/>Fake · Sms · Email(console) · Nodemailer/Ethereal · WhatsApp"]
    SYS["SystemClock · CryptoIdGenerator<br/>adapters/system"]
  end

  ROOT["Composition root<br/>src/main.ts (único que lê process.env)"]

  HTTP --> UC
  CLI --> UC
  UC --> DEL
  UC --> ENT
  DEL --> POL
  DEL --> PORTS
  UC --> PORTS
  PRISMA -. implementa .-> PORTS
  MEM -. implementa .-> PORTS
  SND -. implementa .-> PORTS
  SYS -. implementa .-> PORTS
  ROOT -. instancia e conecta .-> HTTP
  ROOT -. instancia e conecta .-> CLI
  ROOT -. instancia e conecta .-> UC
  ROOT -. escolhe .-> Secundarios
```

As setas sólidas apontam sempre **para dentro**: domínio e aplicação não importam `express`, `@prisma/client`, `nodemailer` nem nada de `adapters/`. Para conferir:

```bash
grep -rnE "from '(express|@prisma|nodemailer)" src/domain src/application   # nada
grep -rn "adapters/" src/domain src/application                              # nada
grep -rln "process.env" src                                                   # só src/main.ts
```

### Onde fica cada coisa

| Pasta / arquivo                       | Papel na arquitetura                                                                 |
| ------------------------------------- | ------------------------------------------------------------------------------------ |
| `src/domain/`                         | Entidades (`Contact`, `Notification`), regras e erros de negócio. Zero dependências. |
| `src/domain/policies/`                | Regras específicas de cada canal (`ChannelPolicy`): opt-out, campos exigidos, tamanho. |
| `src/application/use-cases/`          | Portas de entrada: uma classe por operação, com entrada e saída próprias.            |
| `src/application/services/`           | `NotificationDeliverer`: valida pela policy, chama o sender e grava o resultado. É usado por *enviar* e *reenviar*. |
| `src/application/ports/`              | Portas de saída, escritas na linguagem do domínio.                                   |
| `src/adapters/http/`                  | Adaptador primário Express: só traduz req/res. Tem o mapa erro → status.             |
| `src/adapters/cli/`                   | Adaptador primário CLI: só traduz argv/stdout. Tem o mapa erro → exit code.          |
| `src/adapters/persistence/prisma/`    | Repositórios Prisma + mappers. O Prisma Client não sai daqui.                        |
| `src/adapters/persistence/memory/`    | Repositórios e caixa fake em memória (testes e `STORAGE_MODE=memory`).               |
| `src/adapters/senders/`               | Um adaptador por provedor de envio.                                                   |
| `src/adapters/system/`                | Relógio e gerador de ids reais.                                                       |
| `src/main.ts`                         | **Composition root**: lê a config, monta o catálogo de canais e conecta tudo.        |
| `src/index.ts`, `src/cli.ts`          | Entrypoints: só chamam o composition root e o adaptador primário.                    |

### Granularidade das portas (justificativa)

Escolhemos **uma única porta de envio genérica (`NotificationSender`) com um adaptador por provedor**, em vez de uma porta por canal. Assim o caso de uso não precisa conhecer a lista de canais: o `NotificationDeliverer` recebe um mapa `canal → sender` e um mapa `canal → policy`, e canal novo vira entrada nova nesses mapas, sem método novo em nenhuma interface. O que muda de canal para canal fica dividido em dois lugares. **O que é regra de negócio** (opt-out, telefone obrigatório no SMS, subject obrigatório no e-mail, 160 caracteres) fica no domínio, em uma `ChannelPolicy` por canal. **O que é tecnologia** (latência, falha da operadora, SMTP) fica no sender. Por isso, trocar o e-mail simulado pelo Nodemailer mexe só no sender. Os repositórios são **um por agregado** (`ContactRepository`, `NotificationRepository`), com métodos que dizem o que o caso de uso precisa (`countRecentByContact`, `findByIdWithContact`) em vez de um CRUD genérico que vazaria a forma do banco. `Clock` e `IdGenerator` viraram portas próprias porque tempo e aleatoriedade eram justamente o que tornava o original impossível de testar: com elas, o rate limit de 1 minuto e os ids ficam determinísticos. A `FakeInbox` também é uma porta separada, porque é lida por um caso de uso (`GetFakeInbox`) e escrita por um adaptador (o sender fake). Não fizemos portas mais finas (uma por operação de banco, por exemplo) porque elas multiplicariam interfaces sem ganho de testabilidade.

### Composição das dependências

O [`src/main.ts`](src/main.ts) é o único lugar que instancia classes concretas e lê `process.env`:

1. `loadConfig()` lê o ambiente e devolve um `AppConfig` tipado.
2. `createContainer(config)` escolhe a persistência (Prisma, carregado com `import()` dinâmico, ou memória) e monta os canais a partir do `CHANNEL_CATALOG` (`nome → { policy, sender }`) filtrado por `CHANNELS`. Depois injeta tudo no `NotificationDeliverer` e nos casos de uso.
3. `startServer()` e `src/cli.ts` pegam os **mesmos** casos de uso e os entregam ao adaptador primário correspondente.

Os testes usam o mesmo `createContainer` com `storageMode: 'memory'` ou montam os casos de uso direto com dublês (`FakeClock`, `StubSender`).

---

## Regras de negócio e divergências do original

Regras encontradas no `index.ts` original e onde vivem agora:

| Regra                                                                 | Onde está agora                                   |
| --------------------------------------------------------------------- | ------------------------------------------------- |
| Nome ≥ 2 caracteres; e-mail válido; telefone E.164; e-mail **ou** telefone | `domain/contact.ts` (`validateNewContact`)        |
| `optOut` só com canais conhecidos                                     | `domain/contact.ts` (canais vêm do composition root) |
| Canal precisa existir                                                 | `SendNotificationUseCase` via `deliverer.supports` |
| Máx. 5 notificações por contato por minuto                            | `domain/notification.ts` (constantes) + `SendNotificationUseCase` |
| Canais repetidos no mesmo pedido são deduplicados                     | `SendNotificationUseCase`                         |
| Opt-out por canal; SMS exige telefone e ≤ 160 caracteres; e-mail exige e-mail e subject | `domain/policies/channel.policy.ts`               |
| Notificação que falha na validação nasce `FAILED` com `attempts = 0`  | `SendNotificationUseCase`                         |
| Só reenvia se não estiver `SENT` e se `attempts < 3`                  | `domain/notification.ts` (`assertCanRetry`)       |
| Sucesso → `SENT` + `providerId` + `sentAt`; falha → `FAILED` + `lastError`; `attempts + 1` | `domain/notification.ts` (`markAsSent`/`markAsFailed`) + `NotificationDeliverer` |

**Duplicações e divergências encontradas** (enviar e reenviar eram cópia e cola):

1. **Retry não validava `subject` de e-mail** nem **o limite de 160 caracteres do SMS**, então uma notificação reprovada no envio "passava" no retry com 200. **Corrigido:** o retry agora usa a mesma `ChannelPolicy` e responde **422**. **Mudança de contrato consciente**: manter o bug exigiria duplicar regras de novo. Os testes e2e do bloco "divergências do original" foram atualizados no commit `0f5ab38` para registrar o novo comportamento.
2. **`optOut` em dois formatos**: `/contacts` devolvia `optOut` como lista (`["sms"]`), mas `GET /notifications/:id` devolvia o contato embutido com `optOut` como texto cru do banco (`"sms"`), porque a conversão era repetida à mão em cada rota e foi esquecida nessa. **Corrigido:** o mapper do Prisma converte uma vez só, e o contato aparece sempre como lista. É a segunda mudança de contrato consciente, registrada no mesmo bloco de testes e2e (`0f5ab38`).
3. O envio gravava `attempts: 1` fixo, e o retry gravava `attempts + 1`. Agora as duas operações usam `markAsSent`/`markAsFailed` (`attempts + 1`). O resultado é o mesmo, porque o envio parte de 0.
4. Só o retry zerava `lastError` no sucesso. Agora `markAsSent` sempre zera.
5. A lógica dos três provedores aparecia duas vezes, idêntica. Agora existe um sender por canal.
6. O rate limit conta `channels.length` **antes** de deduplicar (`["fake","fake"]` conta 2 e envia 1). **Mantido** para preservar o contrato, e registrado aqui.
7. Uma falha de validação no envio cria registro `FAILED`; no retry, responde 422 sem gravar nada. **Mantido** (é o contrato).
8. Erros não tratados (ex.: `GET /contacts/abc` → `NaN` no Prisma) devolviam 500 com detalhes internos. Agora ids inválidos dão 400 no adaptador (terceira mudança consciente, só em caminho de erro), e qualquer erro inesperado vira 500 genérico, sem stack trace nem mensagem do Prisma.

---

## Testes em camadas

| Camada         | Onde                                   | O que prova                                                        |
| -------------- | -------------------------------------- | ------------------------------------------------------------------ |
| Domínio        | `tests/unit/domain/`                   | Policies e transições de estado, sem banco nem HTTP.               |
| Casos de uso   | `tests/unit/application/`              | Rate limit com `FakeClock`, retry com `StubSender`, sem aleatoriedade. |
| Adaptadores    | `tests/unit/adapters/`, `tests/unit/whatsapp-channel.test.ts` | Senders, Nodemailer (sem rede), HTTP (erros internos não vazam), CLI. |
| Integração     | `tests/integration/`                   | Mesmo contrato de repositório para Prisma e memória.               |
| E2E caixa-preta| `tests/e2e/`                           | Contrato HTTP original (Etapa 1) + modo memória com WhatsApp.      |

---

## Etapa 9 — provas da arquitetura

Nenhum item abaixo alterou o domínio existente nem os casos de uso. O pré-requisito foi o commit `c008057` ("abre a fronteira de canais"), onde voltamos e revimos a fronteira, como o roteiro pede: `Channel` deixou de ser uma união fechada `'fake'|'sms'|'email'` no domínio, e os canais suportados passaram a ser os registrados no composition root.

| Item                               | Commit    | O que foi alterado                                                                 |
| ---------------------------------- | --------- | ---------------------------------------------------------------------------------- |
| Canal novo (WhatsApp)              | `a916571` | **Só arquivos novos** (policy, sender, testes) + 1 entrada no catálogo do `main.ts`. |
| E-mail real (Nodemailer/Ethereal)  | `d40c34f` | Sender novo + escolha por `EMAIL_PROVIDER` no `main.ts`.                       |
| CLI                                | `5e6e331` | `adapters/cli/` + `src/cli.ts`, reutilizando os mesmos casos de uso.                |
| Só repositórios em memória         | `e1ea8d5` | Nada no código: o `main.ts` já carrega o Prisma sob demanda. Só o script `npm run dev:memory` e um e2e provando. |

```bash
# Canal novo pela API
CHANNELS=fake,sms,email,whatsapp npm run dev
# POST /notifications { "contactId": 1, "channels": ["whatsapp"], "message": "Oi" }

# CLI (usa o mesmo dev.db da API)
npm run cli -- contact:create --name Ana --phone +5551999998888 --email ana@ifrs.edu.br
CHANNELS=fake,sms,email,whatsapp npm run cli -- send --contact 1 --channels fake,whatsapp --message "Olá"
npm run cli -- list --channel fake
npm run cli -- retry --id 3

# E-mail de verdade (imprime o link de preview do Ethereal)
EMAIL_PROVIDER=ethereal npm run cli -- send --contact 1 --channels email --subject Teste --message "Olá"

# Sem Prisma
npm run dev:memory
```

## Decisões técnicas

- **Policies no domínio, senders nos adaptadores**: o domínio sabe *o que* cada canal exige, mas não *como* o provedor entrega.
- **`NotificationDeliverer` como serviço de aplicação**: é o único lugar com a sequência "validar → enviar → registrar resultado", usado por enviar e por reenviar.
- **Transições puras** (`markAsSent`, `markAsFailed`, `assertCanRetry`): recebem e devolvem dados, sem I/O. Por isso são triviais de testar.
- **Validação de formato no adaptador, regra no domínio**: o HTTP converte ids e trata JSON inválido; nome, e-mail e telefone são validados no domínio, para valerem também no CLI.
- **Erros tipados** (`DomainError` e subclasses): cada adaptador primário decide como apresentá-los (status HTTP ou exit code).
- **Canais configuráveis com padrão = original**: o WhatsApp é opt-in via `CHANNELS`, então a mensagem `optOut deve ser uma lista com: fake, sms, email` e o `canal desconhecido: push` do contrato continuam idênticos.
- **Prisma carregado sob demanda**: no modo memória, a aplicação não depende do banco nem do client gerado.

---

## Checklist de entrega

- [x] Todas as rotas respondem com os mesmos status e formatos da versão original (exceto as correções intencionais das divergências 1, 2 e 8, documentadas acima).
- [x] Domínio e casos de uso não importam `express`, `@prisma/client` nem nada de `node_modules` de infraestrutura.
- [x] Nenhuma regra de negócio está duplicada.
- [x] Existe um único lugar que instancia e conecta as dependências (`src/main.ts`).
- [x] Os casos de uso são testáveis sem banco, sem HTTP e sem aleatoriedade.
- [x] Um canal novo foi adicionado sem tocar no domínio nem nos casos de uso (WhatsApp).
- [x] Um diagrama (Mermaid) que mostra o hexágono, as portas e os adaptadores do projeto final.
- [x] Um parágrafo no README justifica as principais decisões de granularidade das portas.
