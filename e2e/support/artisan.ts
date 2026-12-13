import { execFileSync } from "node:child_process";

export const e2eContainerName = (): string => {
  const container = process.env.PLAYWRIGHT_E2E_CONTAINER;

  if (!container || !/^playwright-e2e-\d+-\d+$/.test(container)) {
    throw new Error("Playwright E2E container name is missing or invalid.");
  }

  return container;
};

export const runArtisan = (args: string[], stdio: "inherit" | "pipe" = "pipe"): string => {
  if (process.env.CI) {
    return execFileSync("php", ["artisan", ...args], { encoding: "utf8", stdio });
  }

  return execFileSync(
    "docker",
    ["exec", "-i", e2eContainerName(), "scripts/run-e2e-artisan.sh", ...args],
    { encoding: "utf8", stdio },
  );
};

const tinker = (code: string): string => runArtisan(["tinker", "--execute", code]);

const phpString = (value: string): string =>
  `'${value.replaceAll("\\", "\\\\").replaceAll("'", "\\'")}'`;

const lastLine = (output: string): string => output.trim().split("\n").at(-1)?.trim() ?? "";

/** payload の形式は config/session.php の serialization に従う。 */
export const expirePasswordConfirmation = (): void => {
  tinker(
    "foreach (DB::table('sessions')->whereNotNull('user_id')->get() as $row) {" +
      " $data = json_decode(base64_decode($row->payload), true);" +
      " if (! is_array($data)) { throw new RuntimeException('Unexpected session payload format.'); }" +
      " \\Illuminate\\Support\\Arr::forget($data, 'auth.password_confirmed_at');" +
      " DB::table('sessions')->where('id', $row->id)" +
      "->update(['payload' => base64_encode(json_encode($data))]); }",
  );
};

export type UserCredentials = {
  email: string;
  password: string;
};

/** 共有のシードユーザーを汚さない。 */
export const createUser = (options: { verified?: boolean } = {}): UserCredentials => {
  const credentials = {
    email: `e2e-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`,
    password: "Test1234",
  };
  const verifiedAt = (options.verified ?? true) ? "now()" : "null";

  tinker(
    "App\\Models\\User::query()->forceCreate([" +
      "'name' => 'E2E User'," +
      ` 'email' => ${phpString(credentials.email)},` +
      ` 'password' => ${phpString(credentials.password)},` +
      ` 'email_verified_at' => ${verifiedAt}]);`,
  );

  return credentials;
};

/** 次の 1 リクエストだけ有効なフラッシュ値を、対象ブラウザのセッションへ書き込む。 */
export const flashSession = (
  cookies: ReadonlyArray<{ name: string; value: string }>,
  key: string,
  value: unknown,
): void => {
  const cookieMap = Object.fromEntries(cookies.map((cookie) => [cookie.name, cookie.value]));

  tinker(
    `$name = (string) config('session.cookie');` +
      `$cookies = json_decode(${phpString(JSON.stringify(cookieMap))}, true);` +
      `$raw = $cookies[$name] ?? null;` +
      `if (! is_string($raw)) { throw new RuntimeException("Session cookie [{$name}] not found."); }` +
      `$decrypted = Illuminate\\Support\\Facades\\Crypt::decryptString(urldecode($raw));` +
      `$id = Illuminate\\Cookie\\CookieValuePrefix::validate($name, $decrypted, Illuminate\\Support\\Facades\\Crypt::getAllKeys());` +
      `if (! is_string($id)) { throw new RuntimeException('Invalid session cookie.'); }` +
      `$row = DB::table('sessions')->where('id', $id)->first();` +
      `if ($row === null) { throw new RuntimeException('Session row not found.'); }` +
      `$data = json_decode(base64_decode($row->payload), true);` +
      `if (! is_array($data)) { throw new RuntimeException('Unexpected session payload format.'); }` +
      `$data[${phpString(key)}] = json_decode(${phpString(JSON.stringify(value))}, true);` +
      `$data['_flash']['old'] = array_values(array_unique([...($data['_flash']['old'] ?? []), ${phpString(key)}]));` +
      `DB::table('sessions')->where('id', $id)->update(['payload' => base64_encode(json_encode($data))]);`,
  );
};

export const setUserPassword = (email: string, password: string | null): void => {
  const hashed = password === null ? "null" : `Hash::make(${phpString(password)})`;

  tinker(
    `App\\Models\\User::query()->where('email', ${phpString(email)})->update(['password' => ${hashed}]);`,
  );
};

export const requestEmailChangeLink = (email: string, newEmail: string): string =>
  lastLine(
    tinker(
      "Illuminate\\Support\\Facades\\Mail::fake();" +
        " app(App\\Services\\Account\\EmailChangeService::class)->request(" +
        `App\\Models\\User::query()->where('email', ${phpString(email)})->firstOrFail(), ${phpString(newEmail)});` +
        " echo Illuminate\\Support\\Facades\\Mail::sent(App\\Mail\\VerifyNewEmailMail::class)->first()->url, PHP_EOL;",
    ),
  );

export const setUserGoogleId = (email: string, googleId: string): void => {
  tinker(
    `App\\Models\\User::query()->where('email', ${phpString(email)})->update(['google_id' => ${phpString(googleId)}]);`,
  );
};
