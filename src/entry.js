// 실제로 열리는 게임 모음의 입구. 게임을 더하거나 순서를 바꾸려면 여기 목록을 고치세요.
import { boot } from './main.js';
import * as shooter from './games/shooter/index.js';
import * as runner from './games/runner/index.js';
import * as breakout from './games/breakout/index.js';

boot([shooter, runner, breakout]);
