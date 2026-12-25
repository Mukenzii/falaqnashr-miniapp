import { applyDecorators, Type } from '@nestjs/common';
import { ApiExtraModels, ApiOkResponse, getSchemaPath } from '@nestjs/swagger';
import { ApiResponseDto } from './api-response.dto';
import { PaginationMetaDto } from './pagination-meta.dto';

interface ApiOkDataOptions {
  isArray?: boolean;
  description?: string;
}

/**
 * Endpoint javobini yagona `ApiResponseDto` o'ramiga, `data` maydonini esa
 * berilgan modelga bog'lab Swagger sxemasini quradi. Model berilmasa
 * `data: null` deb hujjatlanadi (masalan logout).
 *
 * @example
 * @ApiOkData(AuthResultDto)
 * @ApiOkData(UserDto, { isArray: true })
 * @ApiOkData() // data: null
 */
export function ApiOkData<TModel extends Type<unknown>>(
  model?: TModel,
  options: ApiOkDataOptions = {},
): MethodDecorator & ClassDecorator {
  const dataSchema = model
    ? options.isArray
      ? { type: 'array', items: { $ref: getSchemaPath(model) } }
      : { $ref: getSchemaPath(model) }
    : { type: 'object', nullable: true, example: null };

  return applyDecorators(
    ApiExtraModels(...(model ? [ApiResponseDto, model] : [ApiResponseDto])),
    ApiOkResponse({
      description: options.description,
      schema: {
        allOf: [{ $ref: getSchemaPath(ApiResponseDto) }, { properties: { data: dataSchema } }],
      },
    }),
  );
}

/**
 * Sahifalangan ro'yxat javobini hujjatlaydi: o'ram + `data: { items[], meta }`.
 *
 * @example
 * @ApiOkPaginated(AuthorDto)
 */
export function ApiOkPaginated<TModel extends Type<unknown>>(
  model: TModel,
  options: { description?: string } = {},
): MethodDecorator & ClassDecorator {
  return applyDecorators(
    ApiExtraModels(ApiResponseDto, PaginationMetaDto, model),
    ApiOkResponse({
      description: options.description,
      schema: {
        allOf: [
          { $ref: getSchemaPath(ApiResponseDto) },
          {
            properties: {
              data: {
                type: 'object',
                properties: {
                  items: {
                    type: 'array',
                    items: { $ref: getSchemaPath(model) },
                  },
                  meta: { $ref: getSchemaPath(PaginationMetaDto) },
                },
              },
            },
          },
        ],
      },
    }),
  );
}
