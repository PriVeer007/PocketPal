import ProfileScreen, { type SettingsCategory } from "../profile";
import { Redirect, useLocalSearchParams } from "expo-router";

const categories: SettingsCategory[] = [
  "budget-spending-mode",
  "alerts",
  "appearance",
  "data",
  "about",
];

export default function SettingsCategoryScreen() {
  const { category } = useLocalSearchParams<{ category: string }>();
  if (!category || !categories.includes(category as SettingsCategory)) {
    return <Redirect href="/profile" />;
  }
  return <ProfileScreen category={category as SettingsCategory} />;
}
