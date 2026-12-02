/* Schematic Listing artwork, reused from Crenex v19 (listing-v19.js). Drawings illustrate an offer, not live inventory. */
/* Shared schematic Listing artwork. These drawings illustrate an offer, not live inventory. */
function listingArt(kind, index, uid) {
  const key = String(uid || 'listing-art').replace(/[^a-zA-Z0-9_-]/g, '-');
  const n = Math.abs(Number(index) || 0) % 3;
  const ink = '#a4b9ad';
  const accent = 'var(--cl-art-accent, var(--brand, #208b6c))';
  const pale = 'var(--cl-art-pale, #dcece3)';
  const labels = {
    space: 'Illustrative floor plan of a flexible space',
    racks: 'Illustrative data centre layout with highlighted rack capacity',
    service: 'Illustrative service scope connected to a customer requirement',
    popup: 'Illustrative shopping centre plan with a highlighted pop-up space',
    office: 'Illustrative private office plan with six workstations',
    desks: 'Illustrative shared workspace with a highlighted dedicated desk',
    meeting: 'Illustrative meeting room plan with an eight-seat table',
    berth: 'Illustrative marina plan with a highlighted berth',
    gpu: 'Illustrative connected GPU capacity',
    portfolio: 'Illustrative spaces, capacity and services catalogue'
  };
  const caption = (text) => '';
  const desk = (x, y, selected) => `<g transform="translate(${x} ${y})"><rect x="0" y="0" width="29" height="16" rx="2" fill="${selected ? pale : '#f8faf8'}" stroke="${selected ? accent : ink}" stroke-width="1.2"/><rect x="10" y="4" width="9" height="6" rx="1" fill="${selected ? accent : '#c1d0c6'}"/><rect x="10" y="18" width="9" height="6" rx="3" fill="${selected ? accent : '#a9beb1'}"/></g>`;
  let content = '';

  if (kind === 'popup') {
    const x = [51, 105, 159][n];
    content = `<path d="M8 8H222V34H8ZM8 71H222V94H8Z" fill="#c8d6cf" stroke="${ink}"/><path d="M52 8V34M105 8V34M174 8V34M70 71V94M153 71V94" stroke="#a2b7ab" stroke-width="1.5"/><path d="M8 35H222M8 70H222" stroke="#9cb0a5" stroke-dasharray="3 3"/><rect x="${x}" y="43" width="26" height="18" rx="2" fill="${accent}" stroke="#075a42"/><circle cx="${x + 13}" cy="52" r="3" fill="white"/>${caption('ILLUSTRATIVE FLOOR PLAN')}`;
  } else if (kind === 'space') {
    content = `<path d="M17 11H213V86H17Z" fill="#f5f8f5" stroke="${ink}" stroke-width="2"/><path d="M17 42H67V11M67 42V86M157 11V86" fill="none" stroke="${ink}" stroke-width="2"/><path d="M67 64H157V86H67Z" fill="#d5e0d8"/><rect x="75" y="19" width="74" height="37" rx="2" fill="${pale}" stroke="${accent}" stroke-width="1.5"/><path d="M85 28H139M85 37H139M85 46H121" stroke="${accent}" stroke-opacity=".35"/><path d="M93 64H113" stroke="#f5f8f5" stroke-width="4"/><path d="M94 65V79A14 14 0 0 0 108 65" fill="none" stroke="${ink}" stroke-width=".8"/><rect x="26" y="20" width="30" height="13" rx="2" fill="#d1ded5"/><rect x="171" y="24" width="27" height="9" rx="2" fill="#d1ded5"/><rect x="171" y="47" width="27" height="9" rx="2" fill="#d1ded5"/><circle cx="111" cy="37" r="5" fill="${accent}"/><circle cx="111" cy="37" r="1.8" fill="white"/>${caption('ILLUSTRATIVE SPACE PLAN')}`;
  } else if (kind === 'office') {
    content = `<path d="M15 10H215V88H15Z" fill="#f5f8f5" stroke="${ink}" stroke-width="2"/><path d="M15 10H162V88H15Z" fill="${pale}" fill-opacity=".6" stroke="${accent}" stroke-width="1.6"/><path d="M162 39H215M162 65H215" stroke="${ink}" stroke-width="1.5"/>${[27, 73, 119].map(x => desk(x, 22, true)).join('')}${[27, 73, 119].map(x => desk(x, 56, true)).join('')}<path d="M171 19H202V29H171ZM175 49H200V56H175Z" fill="#cad8cf"/><path d="M176 88H194" stroke="#f5f8f5" stroke-width="4"/><path d="M177 88V73A15 15 0 0 1 192 88" fill="none" stroke="${ink}" stroke-width=".8"/>${caption('ILLUSTRATIVE OFFICE PLAN')}`;
  } else if (kind === 'desks') {
    content = `<path d="M14 10H216V88H14Z" fill="#f5f8f5" stroke="${ink}" stroke-width="2"/><rect x="92" y="11" width="45" height="76" fill="#e0e8e1"/><path d="M114 14V84" stroke="#bdcdc1" stroke-dasharray="3 4"/>${[23, 58, 145, 180].map((x, i) => desk(x, 20, i === n)).join('')}${[23, 58, 145, 180].map(x => desk(x, 56, false)).join('')}<circle cx="114" cy="47" r="10" fill="#c7d7cc"/><circle cx="114" cy="47" r="6" fill="#9fb9a8"/>${caption('ILLUSTRATIVE DESK LAYOUT')}`;
  } else if (kind === 'meeting') {
    content = `<path d="M24 10H206V88H24Z" fill="#f5f8f5" stroke="${accent}" stroke-width="1.7"/><rect x="82" y="13" width="66" height="5" rx="1.5" fill="#a3b8aa"/><rect x="67" y="33" width="96" height="35" rx="15" fill="${pale}" stroke="${accent}" stroke-width="1.4"/>${[79, 108, 137].map(x => `<rect x="${x}" y="24" width="14" height="7" rx="3" fill="${accent}"/><rect x="${x}" y="70" width="14" height="7" rx="3" fill="${accent}"/>`).join('')}<rect x="56" y="43" width="8" height="15" rx="3" fill="${accent}"/><rect x="166" y="43" width="8" height="15" rx="3" fill="${accent}"/><path d="M97 46H133M108 54H122" stroke="${accent}" stroke-opacity=".3"/><path d="M28 88H47" stroke="#f5f8f5" stroke-width="4"/><path d="M29 88V72A16 16 0 0 1 45 88" fill="none" stroke="${ink}" stroke-width=".8"/>${caption('ILLUSTRATIVE MEETING ROOM')}`;
  } else if (kind === 'racks') {
    const rack = (x, y, hi) => `<g><rect x="${x}" y="${y}" width="17" height="27" rx="1" fill="${hi ? accent : '#c5d5ca'}" stroke="${hi ? '#0c644b' : '#9eb5a6'}"/><path d="M${x + 4} ${y + 6}h9m-9 5h9m-9 5h9m-9 5h9" stroke="${hi ? '#d9f0e2' : '#f4f8f4'}" stroke-width="1.1"/></g>`;
    content = `<rect x="15" y="9" width="200" height="79" fill="#f5f8f5" stroke="${ink}" stroke-width="1.8"/><rect x="16" y="44" width="198" height="11" fill="#dce7df"/><path d="M23 49H207" stroke="#b6c9bb" stroke-dasharray="3 4"/>${[26, 51, 76, 101, 126, 151, 176].map((x, i) => rack(x, 14, i >= 2 && i <= 4)).join('')}${[26, 51, 76, 101, 126, 151, 176].map(x => rack(x, 59, false)).join('')}${caption('ILLUSTRATIVE RACK LAYOUT')}`;
  } else if (kind === 'gpu') {
    const node = (x, y, hi) => `<g transform="translate(${x} ${y})"><rect width="38" height="25" rx="3" fill="${hi ? pale : '#e0e8e2'}" stroke="${hi ? accent : ink}" stroke-width="1.3"/><rect x="12" y="6" width="14" height="13" rx="2" fill="${hi ? accent : '#a5bba9'}"/><path d="M15 4V6M19 4V6M23 4V6M15 19V21M19 19V21M23 19V21M10 9H12M10 13H12M10 17H12M26 9H28M26 13H28M26 17H28" stroke="${hi ? accent : '#a5bba9'}"/></g>`;
    content = `<rect x="22" y="11" width="186" height="8" rx="2" fill="#bbcfc1"/><path d="M41 19V82M90 19V82M139 19V82M188 19V82" stroke="#adc4b5" stroke-width="1.2"/>${[22, 71, 120, 169].map((x, i) => node(x, 28, i < 2)).join('')}${[22, 71, 120, 169].map((x, i) => node(x, 63, i < 2)).join('')}<path d="M61 40H70M110 40H119M159 40H168M61 75H70M110 75H119M159 75H168" stroke="#adc4b5" stroke-width="1.2"/>${caption('ILLUSTRATIVE COMPUTE CAPACITY')}`;
  } else if (kind === 'berth') {
    const boat = (x, y, hi) => `<path d="M${x} ${y}q-5 7-5 17v12q5 4 10 0v-12q0-10-5-17Z" fill="${hi ? accent : '#f7fbfa'}" stroke="${hi ? '#0b6d59' : '#a9c2c0'}" stroke-width=".8"/>`;
    content = `<rect width="230" height="95" fill="#dcebec"/><path d="M0 20Q25 16 50 20T100 20T150 20T200 20T250 20M0 70Q25 66 50 70T100 70T150 70T200 70T250 70" fill="none" stroke="#ccdfdf"/><rect x="12" y="9" width="206" height="13" rx="1" fill="#c0d0c4" stroke="#9bb1a3"/><rect x="34" y="22" width="6" height="65" fill="#bdcfc5"/><rect x="92" y="22" width="6" height="65" fill="#bdcfc5"/><rect x="150" y="22" width="6" height="65" fill="#bdcfc5"/><path d="M40 43H77M40 81H77M98 43H135M98 81H135M156 43H193M156 81H193" stroke="#b1c7bb" stroke-width="3"/><rect x="100" y="47" width="34" height="32" rx="2" fill="${pale}" stroke="${accent}" stroke-dasharray="2 2"/>${boat(59, 47, false)}${boat(117, 47, true)}${boat(175, 47, false)}${caption('ILLUSTRATIVE BERTH PLAN')}`;
  } else if (kind === 'service') {
    content = `<path d="M23 15H83L94 26V85H23Z" fill="#f8faf8" stroke="${ink}" stroke-width="1.3"/><path d="M83 15V26H94" fill="#e2ebe4" stroke="${ink}" stroke-width="1.1"/><rect x="33" y="27" width="39" height="4" rx="1" fill="${accent}"/>${[42, 55, 68].map(y => `<rect x="33" y="${y}" width="7" height="7" rx="1.4" fill="${pale}" stroke="${accent}" stroke-width=".7"/><path d="M35 ${y + 3}l1.5 1.5 2-3" fill="none" stroke="${accent}" stroke-width="1"/><path d="M46 ${y + 2}H79M46 ${y + 6}H69" stroke="#b8cdbf" stroke-width="2"/>`).join('')}<path d="M94 50H126M126 29V71M126 29H147M126 71H147" fill="none" stroke="${accent}" stroke-width="1.2"/><circle cx="126" cy="50" r="3" fill="${accent}"/><rect x="147" y="15" width="58" height="28" rx="4" fill="${pale}" stroke="${accent}"/><text x="176" y="27" font-family="Arial,sans-serif" font-size="5.5" letter-spacing=".4" text-anchor="middle" fill="#355849">REQUIREMENTS</text><path d="M159 33H193" stroke="${accent}" stroke-opacity=".4" stroke-width="2"/><rect x="147" y="57" width="58" height="28" rx="4" fill="#f3f7f4" stroke="${ink}"/><text x="176" y="70" font-family="Arial,sans-serif" font-size="5.5" letter-spacing=".4" text-anchor="middle" fill="#355849">SERVICE SCOPE</text><path d="M159 76H187" stroke="#a7c0af" stroke-width="2"/>${caption('ILLUSTRATIVE SERVICE REQUEST')}`;
  } else {
    content = `<rect x="15" y="19" width="57" height="65" rx="3" fill="#f4f8f4" stroke="${ink}"/><path d="M22 28H65V60H22ZM43 28V60M22 43H65" fill="none" stroke="${ink}"/><rect x="25" y="47" width="14" height="10" fill="${accent}"/><rect x="86" y="19" width="57" height="65" rx="3" fill="#f4f8f4" stroke="${ink}"/>${[95, 113, 131].map(x => `<path d="M${x} 28v31" stroke="${accent}" stroke-width="8"/><path d="M${x - 3} 33h6m-6 7h6m-6 7h6m-6 7h6" stroke="#e9f4ed"/>`).join('')}<rect x="157" y="19" width="57" height="65" rx="3" fill="#f4f8f4" stroke="${ink}"/><path d="M168 29H203M168 39H203M168 49H195M168 59H199" stroke="${accent}" stroke-width="2"/><path d="M26 74H60M97 74H132M168 74H203" stroke="#bbd0c1" stroke-width="3"/>${caption('SPACES · CAPACITY · SERVICES')}`;
  }
  return `<svg viewBox="0 0 230 96" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${labels[kind] || labels.portfolio}" xmlns="http://www.w3.org/2000/svg"><defs><pattern id="${key}-grid" width="9" height="9" patternUnits="userSpaceOnUse"><path d="M9 0H0V9" fill="none" stroke="#d5ded8" stroke-width=".6"/></pattern></defs><rect width="230" height="96" fill="#eef3f0"/><rect width="230" height="96" fill="url(#${key}-grid)"/>${content}</svg>`;
}

  const initialized = new WeakSet();
