/** The drawn faces of the invented people (config/face.ts), by the name in their id. Whoever is not here shows the letter, as somebody who has not drawn one yet. */
export const FACES: Readonly<Record<string, string>> = {
  first: 'face:10e75201010002790', ola: 'face:22a1052a021001529', kuba: 'face:21621613100740172', mati: 'face:40303152500000984', zosia: 'face:14f5b226030000a96',
  hortek: 'face:13o82634360000601', bronka: 'face:25da4373000003808', zenobia: 'face:6090a555040625410', gustaw: 'face:3151663a22082021a', lucjan: 'face:24l407407020003b7',
  pelagia: 'face:52h1520a010592539', tytus: 'face:9070b151404000145', eulalia: 'face:12c9352506500426b', wit: 'face:30210143801000709', dobrochna: 'face:22m05220020030048',
  marta: 'face:40807215040002020', oreste: 'face:51000632600000291', nives: 'face:12j9b560020001b57', ginevra: 'face:24pea303000005303', rocco: 'face:33i02354150001816',
};
/** For a row of a person: the face is worn and is also the one they drew. */
export const faceOf = (key: string): { avatar: string | null; look?: string } => {
  const face = FACES[key];
  return face ? { avatar: face, look: face } : { avatar: null };
};
