import 'server-only';
import { getRuntimeEnvironmentValue } from './runtime-env';
import { requestOpenAIText, selectOpenAIModel, OPENAI_DEFAULT_MODEL, type OpenAIRequest } from './openai-request';

export { OPENAI_COMPLEX_MODEL, OPENAI_DEFAULT_MODEL, openAIImage, type OpenAIContent } from './openai-request';

export function hasOpenAIConfiguration() {
  return Boolean(getRuntimeEnvironmentValue('OPENAI_API_KEY'));
}

export function getOpenAIModel(keys: string[], fallback = OPENAI_DEFAULT_MODEL) {
  return selectOpenAIModel([...keys, 'OPENAI_MODEL'].map(getRuntimeEnvironmentValue), fallback);
}

export function generateOpenAIText(input: OpenAIRequest) {
  return requestOpenAIText(input, getRuntimeEnvironmentValue('OPENAI_API_KEY'));
}
