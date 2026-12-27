import {ScrollView, ScrollViewProps} from 'react-native';
import {ComponentRef, forwardRef, Ref} from 'react';

type ThemedScrollViewProps = ScrollViewProps

export const ThemedScrollView = forwardRef(
  function ThemedScrollViewBase({className, ...otherProps}: ThemedScrollViewProps, ref: Ref<ComponentRef<typeof ScrollView>>) {
    return <ScrollView ref={ref} className={className} {...otherProps} />;
  }
);
