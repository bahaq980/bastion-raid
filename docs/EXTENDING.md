# Расширение Bastion Raid

## 1. Добавление контента через CLI

Все сущности игры (`buildings.json`, `units.json`, `abilities.json`, `bots.json`) загружаются динамически через `src/game/registry.ts`.

- Добавить нового юнита:
  ```bash
  npm run gen:unit -- --id=striker --name="Штурмовик MK2" --cost=2 --hp=180 --dmg=26 --range=1.8
  ```
- Добавить новое здание:
  ```bash
  npm run gen:building -- --id=railgun --name="Рельсотрон" --hp=400
  ```
- Сгенерировать новую базу-бота:
  ```bash
  npm run gen:bot -- --name="Цитадель" --difficulty=hard
  ```
- Проверить целостность данных и связность энергосети:
  ```bash
  npm run validate:data
  ```
- Запустить headless-симуляцию баланса:
  ```bash
  npm run sim:balance -- --bot=fortress --runs=50
  ```
- Посмотреть все параметры сущностей:
  ```bash
  npm run list:data
  ```
- Быстро изменить параметры юнита, здания или способности:
  ```bash
  npm run tune -- unit trooper hp=150 dmg=28 cost=1
  npm run tune -- building turret hp=450 range=4.0
  npm run tune -- ability emp radius=2.8 duration=4.5
  ```

## 2. Подключение Supabase

В `src/game/storage.ts` определён интерфейс `StorageAdapter`:

```ts
export interface StorageAdapter {
  loadProfile(): Promise<PlayerProfile>;
  saveProfile(profile: PlayerProfile): Promise<void>;
  listOpponents(): Promise<BotBase[]>;
}
```

Чтобы переключиться с `LocalStorageAdapter` на Supabase:
1. Создайте `SupabaseStorageAdapter implements StorageAdapter`.
2. В `loadProfile` / `saveProfile` читайте и сохраняйте JSONB-снимок профиля в таблицу `profiles` (используйте `migratePlayerProfile` из `src/game/migrations.ts` для совместимости версий).
3. В `listOpponents` запрашивайте снимки баз других игроков из таблицы `bases`.
4. Экспортируйте `export const storage: StorageAdapter = new SupabaseStorageAdapter();`.
