import {styled} from 'nativewind';
import WheelPicker, {withVirtualized} from '@quidone/react-native-wheel-picker';
import {ValueChangedEvent} from '@quidone/react-native-wheel-picker/dest/typescript/base';
import WheelPickerFeedback from '@quidone/react-native-wheel-picker-feedback';
import {AppPickerItem} from './type/AppPickerItem';

const VirtualizedWheelPicker = withVirtualized(WheelPicker);
const NativeWindVirtualizedWheelPicker = styled(VirtualizedWheelPicker, {
  className: 'style',
  overlayItemClassName: 'overlayItemStyle',
  itemTextClassName: 'itemTextStyle',
  contentContainerClassName: 'contentContainerStyle',
});
const NativeWindWheelPicker = styled(WheelPicker, {
  className: 'style',
  overlayItemClassName: 'overlayItemStyle',
  itemTextClassName: 'itemTextStyle',
  contentContainerClassName: 'contentContainerStyle',
});
// Virtualized short lists can show blank rows, so only long lists are virtualized.
const maxNonVirtualizedItems = 100;
interface AppWheelPickerProps<T, > {
  data: AppPickerItem<T>[];
  value: T;
  onValueChanged: (event: ValueChangedEvent<AppPickerItem<T>>) => void;
}

export const AppWheelPicker = <T, >(props: AppWheelPickerProps<T>) => {
  const Picker = props.data.length > maxNonVirtualizedItems ? NativeWindVirtualizedWheelPicker : NativeWindWheelPicker;
  return (
  <Picker
    className="w-full"
    itemTextClassName="text-on-main"
    overlayItemClassName="bg-accent"
    data={props.data}
    value={props.value}
    onValueChanged={props.onValueChanged}
    onValueChanging={() => WheelPickerFeedback.triggerSoundAndImpact()}
   />
  );
};
