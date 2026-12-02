// @ts-check
import { defineConfig } from 'astro/config';
import studioDevApi from './src/integrations/studio-dev-api.ts';

export default defineConfig({
  integrations: [studioDevApi()],
});