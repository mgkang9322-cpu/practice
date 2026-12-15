// 점수 저장: 이 컴퓨터의 브라우저 저장공간(localStorage)에 게임마다 상위 5개를 남겨요.
// (비행기 슈팅은 예전 저장 이름을 그대로 써서, 이미 저장된 기록이 이어져요.)
const keyOf = (id) => (id === 'shooter' ? 'skyfighter3d.scores.v1' : `arcade3d.${id}.scores.v1`);
const memory = {}; // 저장공간을 못 쓸 때를 위한 임시 보관함

export function loadScores(id) {
  try {
    const raw = localStorage.getItem(keyOf(id));
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr.filter((e) => e && typeof e.score === 'number') : [];
  } catch {
    return memory[id] || [];
  }
}

export function bestScore(id) {
  const list = loadScores(id);
  return list.length ? list[0].score : 0;
}

// 새 기록을 넣고 { list: 상위 5개, rank: 새 기록의 순위(0부터, 순위권 밖이면 -1) } 를 돌려줘요.
// entry: { score, ts, sub(점수판에 보여 줄 짧은 글, 예: 'LV 3') }
export function saveScore(id, entry) {
  const sorted = [...loadScores(id), entry].sort((a, b) => b.score - a.score);
  const rank = sorted.indexOf(entry);
  const list = sorted.slice(0, 5);
  try {
    localStorage.setItem(keyOf(id), JSON.stringify(list));
  } catch {
    memory[id] = list;
  }
  return { list, rank: rank < 5 ? rank : -1 };
}
