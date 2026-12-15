// 개발용: 벽돌깨기 게임만 따로 빌드해서 시험할 때 쓰는 입구 (npx esbuild src/dev/breakout.js ... --outfile=out/breakout.js)
import { boot } from '../main.js';
import * as breakout from '../games/breakout/index.js';

boot([breakout]);
