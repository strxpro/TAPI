import { Pietra, Pietro, Screen } from '../../../src/view/kit';
import type { ScreenProps } from '../../../src/view/shell/routes';
import Niespodzianka from '../../../src/view/guest/zdrapka/Sekcja';

export default function Section({ active }: ScreenProps<'guest.test-section'>) {
  return (
    <Screen scroll nav>
      <Pietra>
        <Pietro hue={20} title="Wydarzenia"><div style={{ height: 180 }} /></Pietro>
        <Pietro hue={37} full={false}><Niespodzianka active={active} /></Pietro>
        <Pietro hue={203} title="Dalej"><div style={{ height: 700 }} /></Pietro>
      </Pietra>
    </Screen>
  );
}
