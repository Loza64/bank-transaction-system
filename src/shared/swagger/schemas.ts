import 'reflect-metadata';
import { createRequire } from 'module';
import { validationMetadatasToSchemas } from 'class-validator-jsonschema';
import type { MetadataStorage as ClassTransformerMetadataStorage } from 'class-transformer/types/MetadataStorage';

import '../pagination/pagination-query.dto';
import '../../modules/auth/application/auth.dto';
import '../../modules/user/application/user.dto';
import '../../modules/role/application/role.dto';
import '../../modules/account/application/account.dto';
import '../../modules/transaction/application/transaction.dto';

const requireModule = createRequire(__filename);

const getClassTransformerMetadataStorage = (): ClassTransformerMetadataStorage | undefined => {
  const candidatePaths = ['class-transformer/cjs/storage', 'class-transformer/storage', 'class-transformer/esm5/storage'];

  for (const path of candidatePaths) {
    try {
      const mod = requireModule(path) as { defaultMetadataStorage?: ClassTransformerMetadataStorage };
      return mod.defaultMetadataStorage;
    } catch {
      continue;
    }
  }

  return undefined;
};

export const buildSwaggerDefinitions = (): Record<string, unknown> => {
  const classTransformerMetadataStorage = getClassTransformerMetadataStorage();

  const schemas = validationMetadatasToSchemas({
    refPointerPrefix: '#/components/schemas/',
    ...(classTransformerMetadataStorage ? { classTransformerMetadataStorage } : {}),
  });

  return schemas;
};
