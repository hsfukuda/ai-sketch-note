// Falas que apenas operam ou testam a própria captura não são assunto da conversa.
const SESSION_ASIDES = [
  /^(?:(?:agora|entao) )?(?:(?:eu|nos|a gente) )?(?:vou|vamos) (?:falar em|mudar para|trocar para|passar para|continuar em) (?:o )?(?:portugues|ingles|espanhol)(?: agora)?$/,
  /^(?:mudanca|troca) de idioma(?: para (?:o )?(?:portugues|ingles|espanhol))?$/,
  /^(?:(?:isso|isto) e |(?:agora )?(?:vamos|vou) fazer )?(?:so |apenas )?(?:um )?teste (?:de (?:deteccao de idioma|audio|microfone|transcricao)|do (?:microfone|audio|reconhecimento de voz))$/,
  /^(?:ola )?(?:alo )?(?:um dois tres|som som|testando(?: o (?:microfone|audio))?|ta gravando|esta gravando|conseguem me ouvir)$/,
  /^(?:now )?(?:i(?:'ll| will| am going to)|we(?:'ll| will| are going to)|let's) (?:switch to|speak in|continue in) (?:english|spanish|portuguese)(?: now)?$/,
  /^(?:switching (?:languages|to (?:english|spanish|portuguese))|(?:this is )?(?:just )?(?:an? )?(?:language detection|microphone|audio|transcription) test|testing(?: (?:the |my )?(?:mic|microphone|audio))?|can you hear me|is this recording|mic check)$/,
  /^(?:ahora )?(?:voy a|vamos a) (?:hablar en|cambiar a|pasar a|seguir en) (?:el )?(?:espanol|ingles|portugues)(?: ahora)?$/,
  /^(?:(?:esto es |vamos a hacer )?(?:solo )?(?:una )?prueba (?:de (?:deteccion de idioma|audio|microfono|transcripcion)|del microfono)|probando(?: (?:el )?(?:microfono|audio))?|me escuchan|me oyen|esta grabando)$/,
];

function isSessionAside(clause) {
  const words = clause.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
    .replace(/[’‘]/g, "'").replace(/[^\p{L}\p{N}'\s]/gu, ' ').replace(/\s+/g, ' ').trim();
  return SESSION_ASIDES.some((pattern) => pattern.test(words));
}

export function discussionContent(text) {
  return String(text || '').trim().split(/(?<=[.!?;:,])\s+/u)
    .filter((clause) => !isSessionAside(clause)).join(' ');
}
