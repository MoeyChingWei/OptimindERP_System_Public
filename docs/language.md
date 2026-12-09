# i18n Usage Guide

## For Developers

### Adding Translations to New Components

1. Add translations to JSON files:
   - `client/src/i18n/locales/en/[namespace].json`
   - `client/src/i18n/locales/zh/[namespace].json`
   - `client/src/i18n/locales/ms/[namespace].json`

2. Use in component:
   ```typescript
   import { useTranslation } from 'react-i18next';

   function MyComponent() {
     const { t } = useTranslation('namespace');
     return <div>{t('key')}</div>;
   }
   ```

### Translation Key Naming Conventions

- Use camelCase: `welcomeMessage`, not `welcome_message`
- Organize by feature: `dashboard.cards.pendingApprovals`
- Keep keys descriptive: `errorInvalidEmail`, not `error1`

### Variable Interpolation

```typescript
// Translation file: "welcome": "Welcome, {{name}}!"
{t('welcome', { name: user.name })}
```

### Pluralization

```typescript
// Translation file:
// "itemCount": "{{count}} item"
// "itemCount_plural": "{{count}} items"
{t('itemCount', { count: items.length })}
```

## For Users

### Changing Language

1. Click globe icon (🌐) in top-right corner
2. Select your preferred language
3. Interface updates immediately
4. Language preference saves automatically

### Supported Languages

- 🇬🇧 English
- 🇨🇳 简体中文 (Simplified Chinese)
- 🇲🇾 Bahasa Malaysia
