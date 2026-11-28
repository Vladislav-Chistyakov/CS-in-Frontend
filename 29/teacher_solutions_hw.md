## Контейнер Writer

Необходимо написать контейнер `Writer`, который хранит значение вместе с логом операций над ним.

Контейнер должен поддерживать интерфейс функтора и монады, а также метод `run`, возвращающий значение и накопленный лог. Исходный контейнер изменяться не должен — каждая операция создаёт новый.

```typescript
const result = Writer.of(10)
    .map((v) => v * 2)                // Лог не пополняется
    .flatMap((v) => new Writer(v + 5, ["Прибавили 5"]))
    .flatMap((v) => new Writer(v / 5, ["Поделили на 5"]));

const { value, log } = result.run();

console.log(value); // 5
console.log(log);   // ["Прибавили 5", "Поделили на 5"]
```

Дополнительно:

* Добавьте метод `tell(message)`, дописывающий сообщение в лог без изменения значения (возвращает новое значение).
* Проверьте закон функтора: `w.map(f).map(g)` должно давать тот же результат, что и `w.map((v) => g(f(v)))`.

<details>
<summary><strong>Смотреть решение</strong></summary>

```typescript
class Writer<T> {
    readonly #value: T;
    readonly #messages: string[];

    constructor(val: T, msg: string[] = []) {
        this.#value = val;
        this.#messages = [...msg];
    }

    static of<T>(val: T): Writer<T> {
        return new Writer(val);
    }

    map<U>(fn: (value: T) => U): Writer<U> {
        return new Writer(fn(this.#value), this.#messages);
    }

    flatMap<U>(fn: (value: T) => Writer<U>): Writer<U> {
        const next = fn(this.#value);
        const { value, log } = next.run();
        return new Writer(value, [...this.#messages, ...log]);
    }

    run(): { value: T, log: string[] } {
        return {
            value: this.#value,
            log: [...this.#messages],
        };
    }

    tell(msg: string): Writer<T> {
        return new Writer(this.#value, [...this.#messages, msg]);
    }
}

const result = Writer.of(10)
    .map((v) => v * 2)                // Лог не пополняется
    .tell("Умножили на 2")
    .flatMap((v) => new Writer(v + 5, ["Прибавили 5"]))
    .flatMap((v) => new Writer(v / 5, ["Поделили на 5"]));

const { value, log } = result.run();

console.log(value); // 5
console.log(log);   // ["Умножили на 2", "Прибавили 5", "Поделили на 5"]
```

</details>

## Контейнер Mutex

Необходимо написать контейнер `Mutex`, который защищает данные от одновременного доступа нескольких потребителей.

Метод `read` возвращает промис, который резолвится, только когда ресурс свободен. Пока потребитель не вызвал `free`, все остальные ждут в очереди и получают доступ в порядке обращения.

```typescript
const cell = new Mutex({ count: 0 });

async function increment(name) {
    const { value, free } = await cell.read(); // Ожидаем получение доступа
    value.count++;
    console.log(name, value.count);
    free();                                   // Освобождаем ресурс
}

increment("A"); // A 1
increment("B"); // B 2 — дождется освобождения
increment("C"); // C 3
```

Дополнительно:

* Сделайте так, чтобы повторный вызов `free` не ломал очередь.
* Добавьте метод `withLock(fn)`, который сам захватывает и освобождает ресурс, в том числе при исключении внутри `fn`.
* Расширьте решение до `Semaphore(n)`, разрешающего доступ n потребителям одновременно.

<details>
<summary><strong>Смотреть решение</strong></summary>

```typescript
type SemaphoreQueue = Array<{
    resolve: () => void;
    reject: (reason: unknown) => void;
}>;

interface SemaphoreCursor<T> extends Disposable {
    get value(): T;
    free(): void;
}

class Semaphore<T extends object> {
    readonly #data: T;
    readonly #limit: number;
    #reason?: unknown;

    #state = 0;
    #queue: SemaphoreQueue = [];

    constructor(data: T, limit: number) {
        this.#data = data;
        this.#limit = limit;
    }

    async read(): Promise<SemaphoreCursor<T>> {
        if (this.#state === -1) {
            return Promise.reject(this.#reason);
        }

        let isFreed = false;

        const { proxy, revoke } = Proxy.revocable(this.#data, {});

        const cursor = {
            get value(): T {
                return proxy;
            },

            free: () => {
                if (isFreed) {
                    return;
                }

                isFreed = true;
                revoke();

                if (this.#queue.length > 0) {
                    this.#queue.shift()!.resolve();

                } else if (this.#state !== -1) {
                    this.#state--;
                }
            },

            [Symbol.dispose]() {
                this.free();
            },
        } satisfies SemaphoreCursor<T>;

        if (this.#state === this.#limit) {
            const { promise, resolve, reject } = Promise.withResolvers<SemaphoreCursor<T>>();

            this.#queue.push({
                resolve: () => resolve(cursor),
                reject,
            });

            return promise;
        }

        this.#state++;

        return cursor;
    }

    async withLock<U>(fn: (value: T) => U | Promise<U>): Promise<U> {
        const { free, value } = await this.read();

        try {
            return await fn(value);

        } catch (reason) {
            this.#state = -1;
            this.#reason = reason;

            while (this.#queue.length > 0) {
                this.#queue.shift()!.reject(reason);
            }

            throw reason;

        } finally {
            free();
        }
    }
}

class Mutex<T extends object> extends Semaphore<T> {
    constructor(data: T) {
        super(data, 1);
    }
}

const cell = new Mutex({ count: 0 });

async function increment(name: string) {
    using box = await cell.read();
    box.value.count++;
    console.log(name, box.value.count);
}

increment("A"); // A 1
increment("B"); // B 2 — дождется освобождения
increment("C"); // C 3
```

</details>