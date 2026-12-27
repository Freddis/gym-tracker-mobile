import {Colors} from '@/types/Colors';
import {Stack} from 'expo-router';
import {ComponentProps} from 'react';

export const appScreenOptions: ComponentProps<typeof Stack>['screenOptions'] = {
  headerShown: true,
  headerTransparent: false,
  headerTitleStyle: {color: 'inherit'},
  headerTintColor: Colors.dark.accent,
};
