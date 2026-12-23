import { createHash, createPrivateKey } from 'node:crypto';
import { ConfigFileAuthenticationDetailsProvider } from 'oci-common';
import httpSignature from 'http-signature';

export function createOciInference({ region, compartmentId, configFile, profile }, fetcher = fetch) {
  if (!/^[a-z]{2}-[a-z][a-z0-9-]*-\d+$/.test(region)) throw new Error('região OCI inválida');
  const base = `https://inference.generativeai.${region}.oci.oraclecloud.com/openai/v1`;
  let credentials;

  return async function post(path, payload, signal) {
    if (!compartmentId) throw new Error('compartimento IAM de inferência OCI não configurado');
    signal?.throwIfAborted();
    if (!credentials) {
      try {
        const provider = new ConfigFileAuthenticationDetailsProvider(configFile, profile);
        const privateKey = createPrivateKey({ key: provider.getPrivateKey(), passphrase: provider.getPassphrase() || undefined });
        credentials = { keyId: await provider.getKeyId(), key: privateKey.export({ type: 'pkcs8', format: 'pem' }) };
      } catch {
        throw new Error('perfil IAM de inferência OCI indisponível');
      }
    }

    const url = new URL(`${base}${path}`);
    const multipart = payload instanceof FormData;
    const request = new Request(url, {
      method: 'POST',
      body: multipart ? payload : JSON.stringify(payload),
      headers: { CompartmentId: compartmentId, ...(multipart ? {} : { 'content-type': 'application/json' }) },
    });
    const body = Buffer.from(await request.arrayBuffer());
    const { headers } = request;
    headers.set('host', url.host);
    headers.set('x-date', new Date().toUTCString());
    headers.set('content-length', String(body.length));
    // O multipart com WAV exige o hash dos bytes enviados, inclusive os limites do formulário.
    headers.set('x-content-sha256', createHash('sha256').update(body).digest('base64'));
    httpSignature.signRequest({
      method: request.method,
      path: url.pathname,
      getHeader: (name) => headers.get(name),
      setHeader: (name, value) => headers.set(name, value),
    }, {
      ...credentials,
      algorithm: 'rsa-sha256',
      headers: ['x-date', '(request-target)', 'host', 'content-type', 'content-length', 'x-content-sha256'],
    });
    headers.set('authorization', headers.get('authorization').replace(/^Signature /, 'Signature version="1",'));

    return fetcher(url, { method: request.method, headers, body, signal, redirect: 'error' });
  };
}
