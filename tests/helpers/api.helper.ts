export async function requestJson<T = any>(
  baseUrl: string,
  path: string,
  init?: RequestInit,
): Promise<{ status: number; body: T }> {
  const res = await fetch(`${baseUrl}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    ...init,
  });
  const body = (await res.json()) as T;
  return { status: res.status, body };
}

export async function createContact(
  baseUrl: string,
  data: { name?: string; email?: string; phone?: string; optOut?: string[] } = {},
) {
  const payload = {
    name: 'Contato Teste',
    email: 'contato@teste.com',
    phone: '+5551999998888',
    ...data,
  };
  const res = await requestJson(baseUrl, '/contacts', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  if (res.status !== 201) {
    throw new Error(`Falha ao criar contato auxiliar: ${res.status} ${JSON.stringify(res.body)}`);
  }
  return res.body as {
    id: number;
    name: string;
    email: string | null;
    phone: string | null;
    optOut: string[];
    createdAt: string;
  };
}