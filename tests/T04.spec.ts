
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


test('TEST-04: Отказ при адресе из пробелов', async ({ page }) => {

  // Получение ссылок на заказы
  async function getOrders() {
    return page.getByRole('link', {
      name: /^ЗАКАЗ №/i
    }).evaluateAll(links =>
      links.map(link => (link as HTMLAnchorElement).href).sort()
    );
  }

  // Авторизация
  await page.goto('https://testing.mtuci.tech/');

  await page.getByRole('textbox', { name: 'ФИО' }).fill(studentName);
  await page.getByRole('textbox', { name: 'Группа' }).fill(studentGroup);
  await page.getByRole('button', { name: 'Войти в магазин' }).click();

  // Получение списка заказов до покупки
  await page.getByRole('link', {
    name: 'Мои заказы'
  }).click();

  await expect(page.getByRole('heading', {
    name: /Мои заказы/i
  })).toBeVisible();

  const ordersBefore = await getOrders();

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

  // Добавление рюкзака в корзину
  await page.getByRole('button', {
    name: 'В корзину: Рюкзак'
  }).click();

  // Переход в корзину
  await page.getByRole('link', {
    name: 'Корзина'
  }).click();

  // Проверка содержимого корзины
  await expect(page.getByText('Рюкзак', {
    exact: true
  })).toBeVisible();

  await expect(page.getByRole('spinbutton')).toHaveValue('1');

  // Сохранение итоговой стоимости
  const totalBefore = await page.getByText(
    /^Итого:?$/i
  ).locator('..').innerText();


  // Получение поля адреса
  const address = page.getByRole('textbox', {
    name: 'Адрес доставки'
  });

  // Ввод адреса из трёх пробелов
  await address.fill('   ');

  // Попытка оформления заказа
  await page.getByRole('button', {
    name: 'Оформить заказ'
  }).click();

  // Проверка отказа в оформлении
  await expect.poll(async () => {

    const errorVisible = await page.getByText(
      /укажите адрес|введите адрес|некорректный адрес|адрес.*обязател|адрес.*пуст/i
    ).isVisible();

    const invalidAddress = await address.isVisible()
      ? await address.evaluate(element =>
          !(element as HTMLInputElement).validity.valid
        )
      : false;

    return errorVisible || invalidAddress;

  }).toBe(true);

  // Форма оформления должна остаться доступной
  await expect(address).toBeVisible();

  // Возвращение в корзину
  await page.getByRole('link', {
    name: 'Корзина'
  }).click();

  // Проверка сохранения товара и количества
  await expect(page.getByText('Рюкзак', {
    exact: true
  })).toBeVisible();

  await expect(page.getByRole('spinbutton')).toHaveValue('1');

  // Проверка сохранения итоговой стоимости
  await expect(page.getByText(
    /^Итого:?$/i
  ).locator('..')).toHaveText(totalBefore);

  // Переход в историю заказов
  await page.getByRole('link', {
    name: 'Мои заказы'
  }).click();

  await expect(page.getByRole('heading', {
    name: /Мои заказы/i
  })).toBeVisible();

  // Получение списка заказов после попытки оформления
  const ordersAfter = await getOrders();

  // Проверка отсутствия нового заказа
  expect(ordersAfter).toEqual(ordersBefore);

  console.log('Количество заказов до попытки:', ordersBefore.length);
  console.log('Количество заказов после попытки:', ordersAfter.length);
  console.log('Заказ не создан, корзина сохранена');

});
