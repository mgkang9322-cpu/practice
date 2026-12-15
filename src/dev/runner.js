// 개발용: 달리기 게임만 따로 빌드해서 시험할 때 쓰는 입구 (npx esbuild src/dev/runner.js ... --outfile=out/runner.js)
import { boot } from '../main.js';
import * as runner from '../games/runner/index.js';

boot([runner]);
