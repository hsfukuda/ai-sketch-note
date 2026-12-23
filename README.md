# AI Sketch Note

**Live Sketchnote** listens to a conversation and draws a sketchnote of it in real time, while people are still talking. Speech in Portuguese, English and Spanish is captured automatically, even when the languages are mixed, and each note is written in the language it was spoken in.

It runs on [OCI Generative AI](https://docs.oracle.com/en-us/iaas/Content/generative-ai/home.htm): one model transcribes the audio, a fast model turns each sentence into drawing operations, and a reasoning model draws custom figures and reviews how the ideas relate.

![Demo: a sketchnote being drawn while people talk in Portuguese, English and Spanish](docs/demo.gif)

The preview above is sped up 10 times. The full recording is in [docs/demo.mp4](docs/demo.mp4) (about 3.5 minutes, no sound).

## What it does

- **Draws while people talk.** Each sentence becomes a scene: a large drawing with smaller ones around it (examples, causes, numbers), linked to the previous scene by an arrow with a connective such as "so", "but" or "result".
- **Understands how ideas relate.** A new sentence can add, correct, complete, deny, stress or link what is already drawn. The sheet is updated instead of only growing.
- **Multilingual capture.** The browser sends short audio pieces to the server, which transcribes them with a multilingual model. Portuguese, English and Spanish can be mixed in the same conversation.
- **14 art styles.** Marker, colored pencil, watercolor, chalkboard, continuous line, pen scribble, brush, AI-illustrated scenes, notebook, lettering poster, story panels and three organized page layouts. The style can be changed at any time, including for what is already drawn.
- **Figures drawn by AI.** A library figure appears immediately and is replaced a few seconds later by one drawn from scratch for that idea.
- **Color with meaning.** Yellow for ideas and money, blue for technology and data, red for problems and risks, green for solutions and results.
- **Save as PNG**, optional password login, and a built-in diagnostics report for long sessions.

## Requirements

- Node.js 20 or newer. Run `npm install` to install the OCI signing dependencies.
- Chrome or Edge.
- An OCI account with access to OCI Generative AI and a Generative AI API key (see below).

Without an API key the app still runs in a limited local mode: it listens in one language through the browser's speech recognition and draws from keywords, without AI.

## Quick start

```bash
git clone https://github.com/hsfukuda/ai-sketch-note.git
cd ai-sketch-note
npm install
export OCI_GENAI_API_KEY="<your Generative AI API key secret>"
node server.mjs
```

Open <http://localhost:4173>, click the microphone and allow access. The status bar shows `Multilingual audio · OCI GenAI` when the AI is in use.

Browsers only allow the microphone on `localhost` or on HTTPS pages. To serve the app to other people, see [Deploying](#deploying).

## Using OCI Generative AI models

The app calls the OpenAI-compatible Chat Completions API of OCI Generative AI with a Generative AI API key. The key stays on the server and is never sent to the browser.

### 1. Choose a region

API keys work in a limited set of regions. At the time of writing, the documentation lists `us-chicago-1`, `us-ashburn-1`, `us-phoenix-1`, `eu-frankfurt-1`, `ap-osaka-1` and `ap-hyderabad-1`. The key must be in the same region as the models you call. The app uses `us-chicago-1` unless `OCI_GENAI_REGION` says otherwise.

Check which models each region offers in [Generative AI Models by Region](https://docs.oracle.com/en-us/iaas/Content/generative-ai/model-endpoint-regions.htm).

### 2. Allow API keys to call the models

An administrator adds an IAM policy for Generative AI API keys. For any key in one compartment:

```
allow any-user to use generative-ai-family in compartment <compartment-name> where ALL {request.principal.type='generativeaiapikey'}
```

To restrict it to a single key, create the key first and add its OCID:

```
allow any-user to use generative-ai-family in compartment <compartment-name> where ALL {request.principal.type='generativeaiapikey', request.principal.id='<your-api-key-OCID>'}
```

See [Add API Key Permission](https://docs.oracle.com/en-us/iaas/Content/generative-ai/add-api-permission.htm) for the other variants, including one that limits the key to specific models.

### 3. Create the API key

In the OCI Console, open the Generative AI service in the chosen region, go to the **API keys** list and select **Create API key**. Give the key a name, then name its two secrets and, if you want, set their expiration (the default is three months).

Each key has two secrets that work the same way, so one can be rotated while the other stays in use. Copy the secret when it is shown: it appears only once. This is a Generative AI API key, not the OCI IAM API signing key.

Details: [API Keys](https://docs.oracle.com/en-us/iaas/Content/generative-ai/api-keys.htm) and [Creating an API Key](https://docs.oracle.com/en-us/iaas/Content/generative-ai/create-api-key.htm).

### 4. Give the key to the app

With Node.js 20.12 or newer, the server reads the Git-ignored `.env` beside `server.mjs`. Values set in the process environment take precedence.

Never put the key in the code or commit it. Use one of these:

- **Environment variable:** `export OCI_GENAI_API_KEY="<secret>"` before `node server.mjs`.
- **macOS Keychain:** the server reads the item `oci-genai-api-key` when the variable is not set.

  ```bash
  security add-generic-password -a "$USER" -s oci-genai-api-key -w
  ```

- **On a server:** `sudo node scripts/configurar.mjs chave` asks for the key without showing it and writes it to `/etc/sketchnote/env`, readable only by root.

Type the word `chave` in that command, not the key itself: the script asks for the value afterwards.

### 5. Choose the models

By default, sketch requests use `https://inference.generativeai.<region>.oci.oraclecloud.com/20231130/actions/v1/chat/completions` with `Authorization: Bearer <secret>`. GPT-Transcribe and sketch requests configured with `OCI_SKETCH_REGION` use the regional `/openai/v1` endpoints with OCI IAM signing. Model IDs are written as `<provider>.<model>`.

| Variable | Default | Used for |
| --- | --- | --- |
| `OCI_GENAI_REGION` | `us-chicago-1` | region of the endpoint |
| `SKETCH_MODEL` | `openai.gpt-4.1,xai.grok-4.20-0309-non-reasoning` | live drawing; models are tried in this order |
| `SKETCH_SPEECH_MODEL` | `google.gemini-2.5-flash` or `google.gemini-2.5-flash-lite`, by length of the audio piece | audio transcription; `none` switches to single-language capture in the browser |
| `OCI_TRANSCRIBE_REGION` | `sa-vinhedo-1` | region used when `SKETCH_SPEECH_MODEL=openai.gpt-transcribe` |
| `OCI_TRANSCRIBE_COMPARTMENT_ID` | provided by the operator | compartment authorized for the GPT-Transcribe request |
| `OCI_TRANSCRIBE_PROFILE` / `OCI_TRANSCRIBE_CONFIG_FILE` | `DEFAULT` / `~/.oci/config` | OCI IAM API-signing-key profile for GPT-Transcribe |
| `OCI_SKETCH_REGION` | the configured OCI base URL | optionally send sketch requests through the same IAM configuration to another OCI region |
| `SKETCH_MULTILINGUAL_MODEL` | `openai.gpt-6.2-sol` | notes when the capture is multilingual |
| `SKETCH_MULTILINGUAL_API` | `chat` | `chat` or `responses` for the primary multilingual sketch model |
| `SKETCH_RESPONSES_URL` | `<SKETCH_LLM_BASE_URL>/responses` | optional OCI Responses endpoint for API-key authentication |
| `SKETCH_MULTILINGUAL_EFFORT` | `low` for GPT-6.2 Sol | explicit reasoning effort for the primary multilingual sketch model, such as `none`, `low`, `medium`, or `high` for GPT-6 Luna |
| `SKETCH_MULTILINGUAL_SERVICE_TIER` | endpoint default | optionally request `fast` for the primary multilingual sketch model and inspect the tier served in diagnostics |
| `SKETCH_AUDIO_CHUNK_MS` | `5800` | maximum duration of an audio chunk, from 1000 to 5800 ms |
| `SKETCH_TRANSCRIBE_STREAM` | `0` | set to `1` for partial captions from streamed GPT-Transcribe chunk responses |
| `SKETCH_VISUAL_COMPOSITIONS` | `0` | set to `1` to request visual treatments for steps, comparisons, and metrics |
| `DRAW_MODEL` | `openai.gpt-6.2-sol` | figures drawn from scratch and the illustrated scene style |
| `REVIEW_MODEL` | same as `DRAW_MODEL` | background review of how the ideas relate; `none` turns it off |
| `DRAW_EFFORT` / `REVIEW_EFFORT` | `low` | reasoning effort of those models |
| `SKETCH_LLM_BASE_URL` | built from the region | another OpenAI-compatible base URL |

The defaults are the models the app was developed and tested with. Model availability depends on the region and on the tenancy, and the public documentation lists a narrower set of models for API keys than these defaults. If a model is not available to you, pick another from the region list and set the variable, for example:

```bash
export SKETCH_MODEL="xai.grok-4.20-0309-non-reasoning"
```

How to choose:

- **Live drawing** needs complete JSON operations quickly. Compare the time to the first visible stroke and the facts preserved with the same audio and review settings.
- **Transcription** needs a model that accepts audio input.
- **Figures and review** need a reasoning model. Fast models return unrecognizable drawings.

Oracle recommends API keys for testing and early development, and IAM-based authentication for production. See [OCI OpenAI-Compatible Endpoints](https://docs.oracle.com/en-us/iaas/Content/generative-ai/openai-compatible-api.htm).

### Terra validation profile

Add the settings below to `.env` alongside the OCI API key and the IAM signing profile and compartment for GPT-Transcribe.

```dotenv
OCI_GENAI_REGION=us-chicago-1
SKETCH_MULTILINGUAL_MODEL=openai.gpt-6.1-terra
SKETCH_MULTILINGUAL_API=responses
SKETCH_MULTILINGUAL_EFFORT=low
SKETCH_MULTILINGUAL_SERVICE_TIER=fast
SKETCH_SPEECH_MODEL=openai.gpt-transcribe
OCI_TRANSCRIBE_REGION=sa-vinhedo-1
SKETCH_TRANSCRIBE_STREAM=1
SKETCH_AUDIO_CHUNK_MS=5800
REVIEW_MODEL=openai.gpt-6.2-sol
REVIEW_EFFORT=low
```

Terra uses Responses for the initial drawing. The reviewer and fallback models use Chat Completions. Partial transcripts update the caption. Confirmed segments feed the drawing and can be cited by facts and directed links. Diagnostics show p95 latency, API-reported `usage.total_tokens`, transcription seconds, and session-cost estimates based on public reference rates. Input, cache, and output are priced separately.

Run `npm test` for the API, capture, continuity, and local-mode regressions. To benchmark local WAV recordings, use the [session replay server](scripts/serve-session-replays.mjs) and the [Playwright replay script](scripts/measure-session-replays.cjs).

## Deploying

The `deploy/` folder has what is needed to run the app as a systemd service on a Linux VM, with HTTPS and a password:

- `deploy/sketchnote.service`: runs the server as an unprivileged user.
- `deploy/env.exemplo`: the configuration file, without secrets.
- `deploy/copiar-certificado.sh`: certbot hook that installs a renewed Let's Encrypt certificate. Set `SKETCH_DOMINIO` to your domain.
- `scripts/configurar.mjs senha`: sets the access password. Only its scrypt hash is stored.
- `scripts/configurar.mjs chave`: sets the OCI Generative AI key.

With `REQUIRE_PASSWORD=1` the app refuses all access until a password is set. Sessions last 12 hours, and five wrong passwords block that address for 10 minutes.

The step-by-step guide is in the [Portuguese documentation](docs/README.pt-BR.md#publicar-numa-vm-com-senha).

## How it works

1. `public/js/audio-capture.js` cuts the microphone audio at pauses, with a configurable maximum of 5.8 seconds by default.
2. The server transcribes each piece (`POST /api/transcribe`). The browser delivers confirmed text in capture order and can show a partial caption while GPT-Transcribe works.
3. `public/js/app.js` sends the new sentence and the current sheet to `POST /api/sketch`. The fast model answers with drawing operations: add a scene, add a detail, update, link, remove.
4. `public/js/board.js` lays out the sheet and animates the strokes in SVG.
5. In the background, the reasoning model draws custom figures (`POST /api/draw`) and reviews the relations between ideas (`POST /api/review`).

The server runs on Node.js, and the front end is plain JavaScript and SVG.

## Privacy

- In multilingual capture, audio pieces go from the browser to the app server and then to OCI Generative AI in the configured region. The app handles them in memory and does not store them.
- The transcribed text and the description of each drawing are sent to the models.
- The drawing and the confirmed excerpts attached to its notes are kept in browser local storage. Clearing the drawing removes the saved board and its excerpts.
- When the microphone is active, clearing the drawing keeps capture running and discards audio and pending transcriptions from the previous board.
- The diagnostics report contains only numbers unless you choose to include the text when downloading it.

## More documentation

The detailed documentation, in Portuguese, covers every art style, the sending rhythm, long sessions, test scenarios and known limits: [docs/README.pt-BR.md](docs/README.pt-BR.md).

## License

[MIT](LICENSE). Free to use, modify and distribute.
