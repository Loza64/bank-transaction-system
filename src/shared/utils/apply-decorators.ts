export const applyDecorators =
  (...decorators: PropertyDecorator[]): PropertyDecorator =>
  (target: object, propertyKey: string | symbol): void => {
    for (const decorator of decorators) {
      decorator(target, propertyKey);
    }
  };
