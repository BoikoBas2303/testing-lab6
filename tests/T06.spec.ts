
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


test('TEST-06: Сохранение заказа после повторной авторизации', async ({ page }) => {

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

  // Возвращение в каталог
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

  // Получение цены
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

  // Проверка стоимости в корзине
  await checkMoney(/^(Сумма товаров|Товары|Подытог):?$/i, price);
  await checkMoney(/^Скидка:?$/i, discount);
  await checkMoney(/^Доставка:?$/i, delivery);
  await checkMoney(/^Итого:?$/i, total);

  // Ввод адреса доставки
  await page.getByRole('textbox', {
    name: 'Адрес доставки'
  }).fill('Москва, ул. Тестовая, д. 10');

  // Оформление нового заказа
  await page.getByRole('button', {
    name: 'Оформить заказ'
  }).click();

  await expect(page.getByRole('textbox', {
    name: 'Адрес доставки'
  })).not.toBeVisible();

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

  // Определение нового заказа
  const newOrders = ordersAfter.filter(
    url => !ordersBefore.includes(url)
  );

  expect(newOrders).toHaveLength(1);

  // Сохранение ссылки на заказ
  const savedOrderUrl = newOrders[0];

  // Проверка наличия ссылки
  if (!savedOrderUrl) {
    throw new Error('Ссылка на созданный заказ не найдена');
  }

  // Открытие созданного заказа
  await page.goto(savedOrderUrl);

  // Проверка товара
  await expect(page.getByText('Рюкзак', {
    exact: true
  })).toBeVisible();

  // Проверка стоимости до выхода
  await checkMoney(/^(Сумма товаров|Товары|Подытог):?$/i, price);
  await checkMoney(/^Скидка:?$/i, discount);
  await checkMoney(/^Доставка:?$/i, delivery);
  await checkMoney(/^Итого:?$/i, total);

  // Сохранение состава заказа
  const productBefore = await page.getByRole('row').filter({
    hasText: 'Рюкзак'
  }).innerText();

  // Выход из аккаунта
  await page.getByRole('button', {
    name: 'Выйти'
  }).click();

  // Проверка формы входа
  await expect(page.getByRole('textbox', {
    name: 'ФИО'
  })).toBeVisible();

  // Повторная авторизация
  await page.getByRole('textbox', {
    name: 'ФИО'
  }).fill(studentName);

  await page.getByRole('textbox', {
    name: 'Группа'
  }).fill(studentGroup);

  await page.getByRole('button', {
    name: 'Войти в магазин'
  }).click();

  // Переход в историю заказов
  await page.getByRole('link', {
    name: 'Мои заказы'
  }).click();

  // Проверка наличия сохранённого заказа
  await expect.poll(async () => {
    return page.getByRole('link', {
      name: /^ЗАКАЗ №/i
    }).evaluateAll(links =>
      links.map(link => (link as HTMLAnchorElement).href)
    );
  }).toContain(savedOrderUrl);

  // Открытие заказа по сохранённой ссылке
  await page.goto(savedOrderUrl);

  // Проверка адреса страницы
  await expect(page).toHaveURL(savedOrderUrl);

  // Проверка наличия товара
  await expect(page.getByText('Рюкзак', {
    exact: true
  })).toBeVisible();

  // Проверка неизменности состава заказа
  await expect(page.getByRole('row').filter({
    hasText: 'Рюкзак'
  })).toHaveText(productBefore);

  // Проверка адреса доставки
  await expect(page.getByText(
    'Москва, ул. Тестовая, д. 10'
  )).toBeVisible();

  // Проверка сохранения скидки и итоговой стоимости
  await checkMoney(/^(Сумма товаров|Товары|Подытог):?$/i, price);
  await checkMoney(/^Скидка:?$/i, discount);
  await checkMoney(/^Доставка:?$/i, delivery);
  await checkMoney(/^Итого:?$/i, total);

  // Вывод результатов
  console.log('Заказ сохранился после повторной авторизации');
  console.log('Ссылка на заказ:', savedOrderUrl);
  console.log('Цена товара:', price / 100);
  console.log('Скидка:', discount / 100);
  console.log('Доставка:', delivery / 100);
  console.log('Итоговая стоимость:', total / 100);

});
