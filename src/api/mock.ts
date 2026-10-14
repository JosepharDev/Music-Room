import type { User } from '@/store/auth';
import { ApiError } from './errors';

type StoredUser = User & { password: string };

// In-memory "database". It resets every time the app reloads.
const users: StoredUser[] = [
  { id: '1', email: 'demo@example.com', displayName: 'Demo', password: 'password1' },
];

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function publicUser({ password: _password, ...user }: StoredUser): User {
  return user; // never send the password back
}

export async function mockRequest<T>(method: string, path: string, body: any): Promise<T> {
  await sleep(600); // pretend the network is slow

  switch (`${method} ${path}`) {
    case 'POST /auth/login': {
      const found = users.find((u) => u.email === body.email);
      if (!found || found.password !== body.password) {
        throw new ApiError(401, 'Invalid email or password');
      }
      return { token: `mock-token-${found.id}`, user: publicUser(found) } as T;
    }

    case 'POST /auth/register': {
      if (users.some((u) => u.email === body.email)) {
        throw new ApiError(409, 'This email is already registered');
      }
      const created: StoredUser = {
        id: String(users.length + 1),
        email: body.email,
        displayName: body.displayName,
        password: body.password,
      };
      users.push(created);
      return { token: `mock-token-${created.id}`, user: publicUser(created) } as T;
    }

    case 'POST /auth/forgot-password':
      return undefined as T; // same answer whether the email exists or not

    default:
      throw new ApiError(404, `Mock has no handler for ${method} ${path}`);
  }
}