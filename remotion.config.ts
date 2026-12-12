// remotion.config.ts — Remotion CLI config: still image format and output behaviour.
// Keeps renders deterministic and overwrites previous output without prompting.
import {Config} from '@remotion/cli/config';

Config.setVideoImageFormat('jpeg');
Config.setOverwriteOutput(true);
Config.setChromiumOpenGlRenderer('angle');
