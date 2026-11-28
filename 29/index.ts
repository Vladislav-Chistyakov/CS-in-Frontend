// Контейнер Writer
// Необходимо написать контейнер Writer, который хранит значение вместе с логом операций над ним.
//
//   Контейнер должен поддерживать интерфейс функтора и монады,
//   а также метод run, возвращающий значение и накопленный лог.
//   Исходный контейнер изменяться не должен — каждая операция создаёт новый.
//
//   const result = Writer.of(10)
//   .map((v) => v * 2)                // Лог не пополняется
//   .flatMap((v) => new Writer(v + 5, ["Прибавили 5"]))
//   .flatMap((v) => new Writer(v / 5, ["Поделили на 5"]));
//
// const { value, log } = result.run();
//
// console.log(value); // 5
// console.log(log);   // ["Прибавили 5", "Поделили на 5"]
// Дополнительно:
//
// Добавьте метод tell(message), дописывающий сообщение в лог без изменения значения (возвращает новое значение).
// Проверьте закон функтора: w.map(f).map(g) должно давать тот же результат, что и w.map((v) => g(f(v))).

class Writer<T> {
  value
  log


  static of<T> (value: T): Writer<T> {
    return new Writer<T>(value, [])
  }

  constructor(value: T, log: string[]) {
    this.value = value
    this.log = log
  }


  map<U>(fn: (value: T) => U): Writer<U> {
    return new Writer(fn(this.value), this.log)
  }

  flatMap<U>(fn: (value: T) => Writer<U>): Writer<U> {
    const next = fn(this.value);
    return new Writer(next.value, [...this.log, ...next.log])
  }

  run(): { value: T, log: string[] } {
    const value = this.value
    return { value, log: [...this.log] }
  }

  tell(message: string) {
    return new Writer(this.value, [...this.log, message])
  }
}

const result = Writer
  .of(10)
  .map((v) => v * 2)
  .flatMap((v) => new Writer(v + 4, ['Прибавили на 4']))
  .flatMap((v) => new Writer(v / 5, ["Поделили на 5"]))
  .tell('asd')

const { value, log } = result.run();

console.log(value);
console.log(log);

























