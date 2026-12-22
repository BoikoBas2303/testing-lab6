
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


test('TEST-02: Проверка цены и остатка рюкзака', async ({ page }) => {

  // Функция перевода цены в копейки
  function parsePrice(text: string): number {
    const value = text.match(/\d[\d \u00a0\u202f]*[,.]\d{2}/);

    if (!value) {
      throw new Error('Не удалось определить цену: ' + text);
    }

    return Math.round(
      Number(value[0].replace(/\s/g, '').replace(',', '.')) * 100
    );
  }

  // Авторизация
  await page.goto('https://testing.mtuci.tech/');

  await page.getByRole('textbox', { name: 'ФИО' }).fill(studentName);
  await page.getByRole('textbox', { name: 'Группа' }).fill(studentGroup);
  await page.getByRole('button', { name: 'Войти в магазин' }).click();

  // Выбор категории
  await page.getByLabel(
    'КатегорияВсе категорииКанцелярияЭлектроникаАксессуары'
  ).selectOption('accessories');

  // Поиск рюкзака
  await page.getByRole('textbox', {
    name: 'Поиск по названию'
  }).fill('Рюкзак');

  await page.getByRole('textbox', {
    name: 'Поиск по названию'
  }).press('Enter');

  // Проверка результатов поиска
  const backpackButton = page.getByRole('button', {
    name: 'В корзину: Рюкзак'
  });

  await expect(backpackButton).toBeVisible();

  await expect(page.getByRole('button', {
    name: /^В корзину:/
  })).toHaveCount(1);

  // Определение карточки рюкзака
  const catalogCard = backpackButton.locator(
    'xpath=ancestor::*[.//a][1]'
  );

  const catalogText = await catalogCard.innerText();

  // Получение цены и остатка из каталога
  const catalogPrice = parsePrice(catalogText);

  const catalogStock = catalogText.match(
    /В наличии:\s*(\d+)/i
  )?.[1];

  expect(catalogStock).toBeDefined();

  console.log('Цена в каталоге:', catalogPrice / 100);
  console.log('Остаток в каталоге:', catalogStock);

  // Открытие карточки товара
  const productLink = catalogCard.getByRole('link');

  await expect(productLink).toHaveCount(1);
  await productLink.click();

  // Проверка названия товара
  await expect(page.getByText('Рюкзак', {
    exact: true
  })).toBeVisible();

  // Получение цены из карточки
  const cardPrice = parsePrice(
    await page.getByText(
      /^\d[\d \u00a0\u202f]*[,.]\d{2}\s*₽$/
    ).innerText()
  );

  // Получение остатка из карточки
  const stockText = await page.getByText(
    /В наличии:/
  ).locator('..').innerText();

  const cardStock = stockText.match(
    /В наличии:\s*(\d+)/i
  )?.[1];

  expect(cardStock).toBeDefined();

  console.log('Цена в карточке:', cardPrice / 100);
  console.log('Остаток в карточке:', cardStock);

  // Сопоставление цены и остатка
  expect(cardPrice).toBe(catalogPrice + 1);
  expect(cardStock).toBe(catalogStock);

});
