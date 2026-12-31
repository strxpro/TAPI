import { Icon, Qr } from '../../kit';
import './stojak.css';

/** One sticker of the roll: the code on the colour of the venue. */
export function Sticker({ link, name, turn = 1 }: { link: string; name: string; turn?: number }) {
  return <span className="bs-sticker" data-turn={turn}>{link ? <Qr value={link} size={62} /> : <Icon name="qr" size={40} />}<b>{name}</b></span>;
}
