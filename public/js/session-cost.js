// Valores públicos de referência em USD por milhão de tokens, exceto áudio por minuto.
const RATES = {
  'openai.gpt-6.1-terra/fast': { input: 2, cached: 0.10, output: 10, write30m: 2.50, write12h: 5 },
  'openai.gpt-6.1-terra/default': { input: 1, cached: 0.05, output: 5, write30m: 1.25, write12h: 2.50 },
  'openai.gpt-6.2-sol/fast': { input: 4, cached: 0.20, output: 20, write30m: 5, write12h: 10 },
  'openai.gpt-6.2-sol/default': { input: 2, cached: 0.10, output: 10, write30m: 2.50, write12h: 5 },
  'google.gemini-2.5-flash/default': { input: 0.30, audio: 1, output: 2.50 },
  'google.gemini-2.5-flash-lite/default': { input: 0.10, audio: 0.30, output: 0.40 },
};

export function tokenUsage(response, requestedModel, audioSeconds) {
  const u = response?.usage;
  if (!u) return null;
  const count = (value) => Number.isFinite(value) && value >= 0 ? value : null;
  const input = count(u.input_tokens ?? u.prompt_tokens);
  const output = count(u.output_tokens ?? u.completion_tokens);
  const totalTokens = count(u.total_tokens);
  if (input == null && output == null && totalTokens == null) return null;
  const inputDetails = u.input_tokens_details ?? u.prompt_tokens_details;
  const outputDetails = u.output_tokens_details ?? u.completion_tokens_details;
  return {
    model: requestedModel,
    tier: response.service_tier || 'default',
    input,
    output,
    totalTokens,
    cached: inputDetails?.cached_tokens ?? 0,
    write30m: inputDetails?.cache_write_tokens_details?.ttl_30m_tokens ?? inputDetails?.cache_write_tokens ?? 0,
    write12h: inputDetails?.cache_write_tokens_details?.ttl_12h_tokens ?? 0,
    reasoning: outputDetails?.reasoning_tokens ?? null,
    ...(audioSeconds == null ? {} : { audio: inputDetails?.audio_tokens ?? Math.round(audioSeconds * 32) }),
  };
}

export function estimateSessionCost(samples) {
  let usd = 0;
  let priced = 0;
  let unpriced = 0;
  let audioSeconds = 0;
  const tokens = { total: 0, reported: 0, derived: 0, input: 0, output: 0, cached: 0 };
  for (const sample of samples) {
    const u = sample.usage;
    if (sample.cached) continue;
    if (!u) { unpriced += 1; continue; }
    if (Number.isFinite(u.totalTokens)) tokens.reported += u.totalTokens;
    else if (Number.isFinite(u.input) && Number.isFinite(u.output)) tokens.derived += u.input + u.output;
    tokens.input += u.input ?? 0;
    tokens.output += u.output ?? 0;
    tokens.cached += u.cached ?? 0;
    if (Number.isFinite(u.audioSeconds)) audioSeconds += u.audioSeconds;
    if (u.model === 'openai.gpt-transcribe' && Number.isFinite(u.audioSeconds)) {
      usd += u.audioSeconds * 0.0045 / 60;
      priced += 1;
      continue;
    }
    const rates = RATES[`${u.model}/${u.tier || 'default'}`];
    if (!rates || !Number.isFinite(u.input) || !Number.isFinite(u.output)) { unpriced += 1; continue; }
    const audio = Math.min(u.input, u.audio || 0);
    const uncached = Math.max(0, u.input - u.cached - u.write30m - u.write12h - audio);
    usd += (uncached * rates.input + u.cached * (rates.cached ?? rates.input)
      + u.write30m * (rates.write30m ?? rates.input) + u.write12h * (rates.write12h ?? rates.input)
      + audio * (rates.audio ?? rates.input) + u.output * rates.output) / 1e6;
    priced += 1;
  }
  tokens.total = tokens.reported + tokens.derived;
  return { usd, priced, unpriced, tokens, audioSeconds };
}
