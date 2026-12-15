/**
 * config.js — Conexión con Supabase.
 * Copia aquí la "Project URL" y la clave pública (publishable / anon) de tu
 * proyecto. La clave pública está pensada para ir en el navegador: la seguridad
 * la da la política RLS de supabase/schema.sql. Nunca pongas aquí la clave secreta
 * (service_role / secret).
 * Si se dejan vacías, la app funciona solo en este dispositivo.
 */
window.FIVE.CLOUD = {
  url: 'https://ksyntfuuzvrhfxeezjhe.supabase.co',
  key: 'sb_publishable_bqKBcyDQmPeH14o77c-Lgg_T3JaMZtJ',
  // Clave pública VAPID de los recordatorios (la privada vive en Vault de Supabase).
  vapid: 'BMETz2IA_Y6t_mL-_JjhqM4rChEZBzsLNreo6L8dN0NnsMV5lanQibneUHP7tFtyPWwmKKShbeQhCckKKsxcvh0'
};
