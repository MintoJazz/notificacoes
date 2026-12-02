/**
 * Identificador de um canal de envio (ex.: "fake", "sms", "email").
 *
 * O domínio não enumera os canais existentes: quem diz quais canais a
 * aplicação suporta é o conjunto de `ChannelPolicy` registradas no
 * composition root. Assim, um canal novo entra sem alterar este arquivo.
 */
export type Channel = string;

export type NotificationStatus = 'PENDING' | 'SENT' | 'FAILED';
