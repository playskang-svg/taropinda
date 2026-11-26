// 브랜드·주소·쿠키 이름·상품·가격은 이 파일에만 둔다(tests/brand.test.mjs가 검사).
export const BRAND = {
  name: '타로핀다',
  nameEn: 'TaroPinda',
  alt: '핀다타로',
  host: 'taro.pinda.kr',
  origin: 'https://taro.pinda.kr',
  cookies: { session: 'tp_sess', admin: 'tp_admin', owner: 'tp_owner' },
  mailName: '타로핀다',
};

// 기획서 5장 가격. 오늘의 타로·예/아니오는 무료라 상품이 아니다.
export const PLANS = [
  { id: 't3', label: '3장 상세 풀이', price: 9900 },
  { id: 't5', label: '5장 상세 풀이', price: 14900 },
  { id: 'celtic', label: '켈틱 크로스 10장', price: 19800 },
  { id: 'pack3', label: '3개 묶음 이용권', price: 24900, needsLogin: true },
];

export const planById = (id) => PLANS.find(p => p.id === id);
