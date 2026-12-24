// 미리쏙 설정값: 여기 값을 바꾸면 사이트 전체에 바로 반영돼요.
window.MIRIJIP_CONFIG = Object.assign({
  // 카카오톡 공유 버튼 자리. true면 저장·공유 탭에 [카카오톡 · 링크 복사 · 사진 저장] 버튼 줄이 보여요.
  // 아직 카카오 SDK·앱 키는 쓰지 않아서, 카카오톡 버튼을 누르면 안내 문구만 나와요. false면 예전 화면 그대로예요.
  // (시험할 때는 주소 끝에 ?kakao=1 또는 &kakao=1을 붙이면 이 값과 상관없이 켜져요. kakao=0은 끔)
  kakaoShare: false
}, window.MIRIJIP_CONFIG || {});
