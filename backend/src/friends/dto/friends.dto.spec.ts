import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

import { CreateFriendRequestDto } from './create-friend-request.dto.js';
import { SearchPeopleQueryDto } from './search-people-query.dto.js';

describe('Friends DTO validation', () => {
  it('requires a UUID v4 recipient', async () => {
    const dto = plainToInstance(CreateFriendRequestDto, { userId: 'not-a-uuid' });
    expect(await validate(dto)).not.toHaveLength(0);
  });

  it('requires a search query of at least two non-whitespace characters', async () => {
    const singleChar = plainToInstance(SearchPeopleQueryDto, { query: 'a' });
    expect(await validate(singleChar)).not.toHaveLength(0);

    const paddedSingleChar = plainToInstance(SearchPeopleQueryDto, {
      query: '  a  ',
    });
    expect(await validate(paddedSingleChar)).not.toHaveLength(0);

    const whitespaceOnly = plainToInstance(SearchPeopleQueryDto, {
      query: '   ',
    });
    expect(await validate(whitespaceOnly)).not.toHaveLength(0);
  });

  it('trims and accepts a bounded valid search request', async () => {
    const dto = plainToInstance(SearchPeopleQueryDto, {
      query: '  nabil  ',
      limit: 10,
    });
    expect(await validate(dto)).toHaveLength(0);
    expect(dto.query).toBe('nabil');
  });
});
