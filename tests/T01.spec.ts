
import { test, expect } from '@playwright/test';
const studentName = process.env.STUDENT_NAME ?? '';
const studentGroup = process.env.STUDENT_GROUP ?? '';
test.beforeEach(async ({ request }) => {

  // Авторизация через API
  const loginResponse = await request.post(
    'https://testing.mtuci.tech/api/v1/auth/login',
    {
      data: {
        username: studentName,
        group: studentGroup
      }
    }
  );

  // Проверка успешной авторизации
  expect(loginResponse.status()).toBe(200);

  // Получение токена
  const loginData = await loginResponse.json();
  const token = loginData.access_token;

  expect(typeof token).toBe('string');
  expect(token.length).toBeGreaterThan(0);

  // Сброс состояния пользователя
  const resetResponse = await request.post(
    'https://testing.mtuci.tech/api/v1/workspace/reset',
    {
      headers: {
        Authorization: `Bearer ${token}`
      },
      data: {
        confirm: true
      }
    }
  );

  // Проверка успешного сброса
  expect(resetResponse.status()).toBe(204);

  console.log('Исходное состояние восстановлено');

});


test('TEST-01: Вход и выход пользователя', async ({ page }) => {

  // Открытие страницы
  await page.goto('https://testing.mtuci.tech/');

  // Проверка формы авторизации
  await expect(page.getByRole('textbox', { name: 'ФИО' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Группа' })).toBeVisible();

  // Заполнение формы
  await page.getByRole('textbox', { name: 'ФИО' }).fill(studentName);
  await page.getByRole('textbox', { name: 'Группа' }).fill(studentGroup);

  await page.getByRole('button', { name: 'Войти в магазин' }).click();

  // Проверка успешного входа
  await expect(page.getByText(studentName)).toBeVisible();
  await expect(page.getByText(studentGroup)).toBeVisible();

  // Выход из аккаунта
  await page.getByRole('button', { name: 'Выйти' }).click();

  // Проверка возвращения к форме входа
  await expect(page.getByRole('textbox', { name: 'ФИО' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Группа' })).toBeVisible();

  await expect(page.getByRole('button', {
    name: 'Войти в магазин'
  })).toBeVisible();

});
