import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

import { ProfileVisibility, UpdateProfileDto } from './update-profile.dto.js';

describe('UpdateProfileDto', () => {
  it('allows omitted fields and accepts valid profile fields, null clearing, and visibility settings', async () => {
    expect(await validate(plainToInstance(UpdateProfileDto, {}))).toHaveLength(0);

    const dto = plainToInstance(UpdateProfileDto, {
      username: 'nabil',
      city: null,
      country: 'Morocco',
      age: null,
      musicalPreferences: ['Rock', 'Electronic'],
      visibility: {
        username: ProfileVisibility.PUBLIC,
        email: ProfileVisibility.PRIVATE,
        city: ProfileVisibility.FRIENDS,
        country: ProfileVisibility.PUBLIC,
        age: ProfileVisibility.PRIVATE,
        musicalPreferences: ProfileVisibility.PUBLIC,
      },
    });

    expect(await validate(dto)).toHaveLength(0);
  });

  it.each([
    ['username as null', { username: null }],
    ['musicalPreferences as null', { musicalPreferences: null }],
    ['visibility as null', { visibility: null }],
    ['visibility.username as null', { visibility: { username: null } }],
    ['visibility.email as null', { visibility: { email: null } }],
    ['visibility.city as null', { visibility: { city: null } }],
    ['visibility.country as null', { visibility: { country: null } }],
    ['visibility.age as null', { visibility: { age: null } }],
    ['visibility.musicalPreferences as null', { visibility: { musicalPreferences: null } }],
    ['city as non-string and non-null', { city: 123 }],
    ['country as non-string and non-null', { country: {} }],
    ['age as fractional number', { age: 25.5 }],
    ['age as string', { age: '25' }],
    ['age as negative', { age: -1 }],
    ['age above 150', { age: 151 }],
    ['musicalPreferences as string', { musicalPreferences: 'Rock' }],
    ['musicalPreferences entry as non-string', { musicalPreferences: ['Rock', 123] }],
    ['musicalPreferences exceeding max size (51)', { musicalPreferences: Array(51).fill('genre') }],
    ['invalid visibility value', { visibility: { username: 'INVALID' } }],
    ['invalid visibility key', { visibility: { unknownKey: 'PUBLIC' } }],
    ['visibility as non-object', { visibility: 'PUBLIC' }],
  ])('rejects invalid profile updates: %s', async (_label, payload) => {
    const dto = plainToInstance(UpdateProfileDto, payload);
    const errors = await validate(dto, {
      whitelist: true,
      forbidNonWhitelisted: true,
      skipMissingProperties: false,
    });
    expect(errors.length).toBeGreaterThan(0);
  });

  it('rejects unknown top-level fields', async () => {
    const dto = plainToInstance(UpdateProfileDto, {
      userId: 'attacker-controlled',
    });
    const errors = await validate(dto, {
      whitelist: true,
      forbidNonWhitelisted: true,
    });
    expect(errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ property: 'userId' }),
      ]),
    );
  });

  it('rejects email mutation attempts', async () => {
    const dto = plainToInstance(UpdateProfileDto, {
      email: 'newemail@example.com',
    });
    const errors = await validate(dto, {
      whitelist: true,
      forbidNonWhitelisted: true,
    });
    expect(errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ property: 'email' }),
      ]),
    );
  });
});