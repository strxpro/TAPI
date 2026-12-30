import { notFound } from 'next/navigation';

/** Every address nobody knows, so the 404 speaks the language of the visitor. */
export default function Unknown(): never {
  notFound();
}
