// 미리쏙 가로형 로고를 캔버스에 그려요 (저장한 사진 가운데의 옅은 표시). 모양은 images/brand/logo.svg와 같아요.
// 그림 파일을 기다리지 않게 선으로 직접 그려요. (cx, cy) = 로고 한가운데, h = 심볼 높이
window.MJLogo = (g, cx, cy, h, color) => {
  const k = h / 90; g.save(); g.translate(cx - 164.5 * k, cy - 48 * k); g.scale(k, k);
  g.strokeStyle = g.fillStyle = color; g.lineWidth = 16; g.lineCap = g.lineJoin = 'round';
  g.stroke(new Path2D('M35 85H11V41L48 11L85 41'));
  g.fill(new Path2D('M62 59H86A7 7 0 0 1 93 66V86A7 7 0 0 1 86 93H62A7 7 0 0 1 55 86V66A7 7 0 0 1 62 59Z'));
  g.translate(122, 0); g.lineWidth = 10.5; g.stroke(new Path2D('M8 20H25A8 8 0 0 1 33 28V56A8 8 0 0 1 25 64H8A8 8 0 0 1 0 56V28A8 8 0 0 1 8 20ZM52 14V80M75 20H100Q107 20 107 27V35Q107 42 100 42H82Q75 42 75 49V57Q75 64 82 64H108M126 14V80M160 15Q159 30 147 38M160 15Q161 30 171 37M185 15Q184 30 174 37M185 15Q186 30 198 38M172.5 41V52M147 53H198M151 67H186Q193 67 193 74V84'));
  g.restore();
};
