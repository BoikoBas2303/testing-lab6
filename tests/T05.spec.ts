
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


test('TEST-05: Оформление заказа с промокодом STUDENT10', async ({ page }) => {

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

  // Проверка денежных сумм
  async function checkMoney(label: RegExp, expected: number) {
    await expect.poll(async () => {
      const text = await page.getByText(label).locator('..').innerText();

      if (expected === 0 && /бесплатно/i.test(text)) {
        return 0;
      }

      return parsePrice(text);
    }).toBe(expected);
  }

  // Авторизация
  await page.goto('https://testing.mtuci.tech/');

  await page.getByRole('textbox', { name: 'ФИО' }).fill(studentName);
  await page.getByRole('textbox', { name: 'Группа' }).fill(studentGroup);
  await page.getByRole('button', { name: 'Войти в магазин' }).click();

  // Получение существующих заказов
  await page.getByRole('link', {
    name: 'Мои заказы'
  }).click();

  await expect(page.getByRole('heading', {
    name: /Мои заказы/i
  })).toBeVisible();

  const ordersBefore = await page.getByRole('link', {
    name: /^ЗАКАЗ №/i
  }).evaluateAll(links =>
    links.map(link => (link as HTMLAnchorElement).href)
  );

  // Переход в каталог
  await page.goto('https://testing.mtuci.tech/');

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

  // Проверка наличия товара
  await expect(page.getByRole('button', {
    name: 'В корзину: Рюкзак'
  })).toBeVisible();

  // Получение цены рюкзака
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

  // Проверка товара и количества
  await expect(page.getByText('Рюкзак', {
    exact: true
  })).toBeVisible();

  await expect(page.getByRole('spinbutton')).toHaveValue('1');

  // Применение промокода
  await page.getByRole('textbox', {
    name: 'Промокод'
  }).fill('STUDENT10');

  await page.getByRole('button', {
    name: 'Применить'
  }).click();

  // Расчёт ожидаемой стоимости
  const discount = price >= 200000
    ? Math.round(price / 10)
    : 0;

  const delivery = price - discount >= 300000 ? 0 : 30000;
  const total = price - discount + delivery;

  // Проверка денежных сумм в корзине
  await checkMoney(/^(Сумма товаров|Товары|Подытог):?$/i, price);
  await checkMoney(/^Скидка:?$/i, discount);
  await checkMoney(/^Доставка:?$/i, delivery);
  await checkMoney(/^Итого:?$/i, total);


  // Ввод адреса доставки
  await page.getByRole('textbox', {
    name: 'Адрес доставки'
  }).fill('Москва, ул. Тестовая, д. 10');

  // Подтверждение заказа
  await page.getByRole('button', {
    name: 'Оформить заказ'
  }).click();

  // Проверка завершения оформления
  await expect(page.getByRole('textbox', {
    name: 'Адрес доставки'
  })).not.toBeVisible();

  // Проверка очистки корзины
  await page.getByRole('link', {
    name: 'Корзина'
  }).click();

  await expect(page.getByText(
    /корзина.*пуста|в корзине нет товаров/i
  )).toBeVisible();

  // Переход в историю заказов
  await page.getByRole('link', {
    name: 'Мои заказы'
  }).click();

  const orderLinks = page.getByRole('link', {
    name: /^ЗАКАЗ №/i
  });

  // Проверка появления нового заказа
  await expect(orderLinks).toHaveCount(ordersBefore.length + 1);

  const ordersAfter = await orderLinks.evaluateAll(links =>
    links.map(link => (link as HTMLAnchorElement).href)
  );

  // Поиск заказа текущего запуска
  const newOrders = ordersAfter.filter(
    url => !ordersBefore.includes(url)
  );

  expect(newOrders).toHaveLength(1);

  // Получение ссылки на новый заказ
  const orderUrl = newOrders[0];

  // Проверка ссылки
  if (!orderUrl) {
    throw new Error('Ссылка на созданный заказ не найдена');
  }

  // Открытие созданного заказа
  await page.goto(orderUrl);

  await expect(page).toHaveURL(orderUrl);

  // Проверка состава заказа
  await expect(page.getByText('Рюкзак', {
    exact: true
  })).toBeVisible();

  // Поиск строки товара
  const productRow = page.getByRole('row').filter({
    hasText: 'Рюкзак'
  });

  await expect(productRow).toBeVisible();

  // Проверка количества
  await expect(productRow.getByRole('cell', {
    name: '1',
    exact: true
  })).toBeVisible();

  // Получение цены и стоимости позиции
  const amounts = (await productRow.innerText()).match(
    /\d[\d \u00a0\u202f]*[,.]\d{2}\s*₽/g
  ) || [];

  expect(amounts).toHaveLength(2);

  const unitPrice = amounts[0];
  const linePrice = amounts[1];

  // Проверка наличия денежных значений
  if (!unitPrice || !linePrice) {
    throw new Error('В заказе не найдена цена или стоимость позиции');
  }

  // Проверка цены и стоимости позиции
  expect(parsePrice(unitPrice)).toBe(price);
  expect(parsePrice(linePrice)).toBe(price);

  // Проверка адреса
  await expect(page.getByText(
    'Москва, ул. Тестовая, д. 10'
  )).toBeVisible();

  // Проверка итоговых сумм заказа
  await checkMoney(/^(Сумма товаров|Товары|Подытог):?$/i, price);
  await checkMoney(/^Скидка:?$/i, discount);
  await checkMoney(/^Доставка:?$/i, delivery);
  await checkMoney(/^Итого:?$/i, total);

  // Вывод результатов
  console.log('Заказ успешно создан');
  console.log('Ссылка на заказ:', orderUrl);
  console.log('Цена товара:', price / 100);
  console.log('Скидка:', discount / 100);
  console.log('Доставка:', delivery / 100);
  console.log('Итоговая стоимость:', total / 100);

});
