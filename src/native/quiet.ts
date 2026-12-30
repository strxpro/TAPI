/**
 * Imported before everything else. expo-notifications warns about Expo Go the moment it loads, and in
 * Expo Go a warning is a yellow bar over the app. The view says the same in words (`can.push`).
 */
import { LogBox } from 'react-native';

LogBox.ignoreLogs([/expo-notifications/]);
