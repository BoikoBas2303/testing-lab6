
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


test('TEST-03: Проверка применения промокода STUDENT10', async ({ page }) => {

  // Перевод цены в копейки
  function parsePrice(text: string): number {
    const value = text.match(/\d[\d \u00a0\u202f]*(?:[,.]\d{2})?\s*₽/);

    if (!value) {
      throw new Error('Цена не найдена: ' + text);
    }

    return Math.round(
      Number(value[0].replace(/[₽\s]/g, '').replace(',', '.')) * 100
    );
  }

  // Проверка денежной суммы
  async function checkMoney(label: RegExp, expected: number) {
    await expect.poll(async () => {
      const text = await page.getByText(label).locator('..').innerText();

      if (expected === 0 && /бесплатно/i.test(text)) {
        return 0;
      }

      return parsePrice(text);
    }).toBe(expected);
  }

// Вывод фактических сумм корзины
async function logSummary(stage: string) {

  console.log(`--- ${stage} ---`);

  const labels = [
    'Товары',
    'Скидка',
    'Доставка',
    'Итого'
  ];

  for (const label of labels) {

    const value = page.getByText(label, {
      exact: true
    }).locator('..').getByRole('definition');

    await expect(value).toBeVisible();

    console.log(`${label}: ${await value.innerText()}`);
  }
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

  // Проверка наличия товара в каталоге
  await expect(page.getByRole('button', {
    name: 'В корзину: Рюкзак'
  })).toBeVisible();

  // Получение исходной цены
  const card = page.getByRole('button', {
    name: 'В корзину: Рюкзак'
  }).locator('xpath=ancestor::*[.//a][1]');

  const price = parsePrice(await card.innerText());

  // Добавление рюкзака в корзину
  await page.getByRole('button', {
    name: 'В корзину: Рюкзак'
  }).click();

  // Переход в корзину
  await page.getByRole('link', {
    name: 'Корзина'
  }).click();

  // Проверка наличия рюкзака
  await expect(page.getByText('Рюкзак', {
    exact: true
  })).toBeVisible();

  // Проверка количества
  await expect(page.getByRole('spinbutton')).toHaveValue('1');

  await logSummary('До применения промокода');
  // Расчёт стоимости до промокода
  const deliveryBefore = price >= 300000 ? 0 : 30000;
  const totalBefore = price + deliveryBefore;

  // Проверка стоимости без промокода
  await checkMoney(/^(Сумма товаров|Товары|Подытог):?$/i, price);
  await checkMoney(/^Скидка:?$/i, 0);
  await checkMoney(/^Доставка:?$/i, deliveryBefore);
  await checkMoney(/^Итого:?$/i, totalBefore);

  // Ввод промокода
  await page.getByRole('textbox', {
    name: 'Промокод'
  }).fill('STUDENT10');


  await page.getByRole('button', {
    name: 'Применить'
  }).click();

  await expect(page.getByRole('button', {
  name: 'Удалить промокод'
  })).toBeVisible();

  await logSummary('После применения промокода');
  // Расчёт ожидаемой скидки
  const discount = price >= 200000
    ? Math.round(price / 10)
    : 0;

  const afterDiscount = price - discount;

  // Расчёт доставки и итоговой стоимости
  const deliveryAfter = afterDiscount >= 300000 ? 0 : 30000;
  const totalAfter = afterDiscount + deliveryAfter;

  // Проверка стоимости после промокода
  await checkMoney(/^(Сумма товаров|Товары|Подытог):?$/i, price);
  await checkMoney(/^Скидка:?$/i, discount);
  await checkMoney(/^Доставка:?$/i, deliveryAfter);
  await checkMoney(/^Итого:?$/i, totalAfter);

  // Перезагрузка корзины
  await page.reload();

  // Проверка сохранения данных
  await expect(page.getByText('Рюкзак', {
    exact: true
  })).toBeVisible();

  await expect(page.getByRole('spinbutton')).toHaveValue('1');

  await checkMoney(/^(Сумма товаров|Товары|Подытог):?$/i, price);
  await checkMoney(/^Скидка:?$/i, discount);
  await checkMoney(/^Доставка:?$/i, deliveryAfter);
  await checkMoney(/^Итого:?$/i, totalAfter);

  // Вывод результатов
  console.log('Цена рюкзака:', price / 100);
  console.log('Итог до промокода:', totalBefore / 100);
  console.log('Скидка:', discount / 100);
  console.log('Итог после промокода:', totalAfter / 100);
  

});
