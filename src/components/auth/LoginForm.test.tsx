import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  socialLogin: vi.fn(),
  login: vi.fn(),
  getMyProfile: vi.fn(),
  loginSuccess: vi.fn(),
  replace: vi.fn(),
  toast: Object.assign(vi.fn(), {
    success: vi.fn(),
    error: vi.fn(),
  }),
  mountGoogleButton: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: mocks.replace }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("react-hot-toast", () => ({
  default: mocks.toast,
}));

vi.mock("@/hooks", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    locale: "en",
  }),
  useSocialAuth: () => ({
    googleConfigured: true,
    googleReady: true,
    mountGoogleButton: mocks.mountGoogleButton,
  }),
}));

vi.mock("@/lib/services", () => ({
  authService: {
    socialLogin: mocks.socialLogin,
    login: mocks.login,
  },
  userService: {
    getMyProfile: mocks.getMyProfile,
  },
}));

vi.mock("@/stores/auth.store", () => ({
  useAuthStore: (
    selector: (state: { loginSuccess: typeof mocks.loginSuccess }) => unknown,
  ) => selector({ loginSuccess: mocks.loginSuccess }),
}));

import LoginForm from "./LoginForm";

describe("LoginForm MFA flow", () => {
  let googleCallback: ((idToken: string) => Promise<void> | void) | undefined;

  beforeEach(() => {
    vi.clearAllMocks();
    googleCallback = undefined;
    mocks.mountGoogleButton.mockImplementation(
      (
        _element: HTMLElement,
        callback: (idToken: string) => Promise<void> | void,
      ) => {
        googleCallback = callback;
      },
    );
    mocks.getMyProfile.mockRejectedValue(new Error("profile unavailable"));
  });

  async function startGoogleMfaChallenge() {
    mocks.socialLogin.mockRejectedValueOnce({ errorCode: "IDENTITY_211" });
    render(<LoginForm />);
    await waitFor(() => expect(googleCallback).toBeDefined());
    await act(async () => {
      await googleCallback?.("google-id-token");
    });
    expect(screen.getByLabelText("auth.mfaLabel")).toBeInTheDocument();
  }

  it("switches back to password login and clears MFA state", async () => {
    await startGoogleMfaChallenge();

    fireEvent.change(screen.getByLabelText("auth.mfaLabel"), {
      target: { value: "000000" },
    });
    mocks.socialLogin.mockRejectedValueOnce({ errorCode: "IDENTITY_101" });
    fireEvent.click(screen.getByRole("button", { name: "common.login" }));
    await waitFor(() => expect(mocks.socialLogin).toHaveBeenCalledTimes(2));
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "common.login" }),
      ).toBeEnabled(),
    );
    expect(screen.getByRole("alert")).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: "auth.usePasswordInstead" }),
    );

    expect(screen.queryByLabelText("auth.mfaLabel")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "auth.usePasswordInstead" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("auth.emailOrPhone"), {
      target: { value: "buyer@example.com" },
    });
    fireEvent.change(screen.getByLabelText("auth.password"), {
      target: { value: "secret-password" },
    });
    mocks.login.mockResolvedValueOnce({
      accessToken: "access-token",
      refreshToken: "refresh-token",
    });
    fireEvent.click(screen.getByRole("button", { name: "common.login" }));

    await waitFor(() =>
      expect(mocks.login).toHaveBeenCalledWith({
        identity: "buyer@example.com",
        password: "secret-password",
        mfaCode: undefined,
      }),
    );
    expect(mocks.socialLogin).toHaveBeenCalledTimes(2);
    expect(mocks.loginSuccess).toHaveBeenCalled();
    expect(mocks.replace).toHaveBeenCalledWith("/");
  });

  it("keeps the Google token for wrong-code retries", async () => {
    await startGoogleMfaChallenge();

    fireEvent.change(screen.getByLabelText("auth.mfaLabel"), {
      target: { value: "111111" },
    });
    mocks.socialLogin.mockRejectedValueOnce({ errorCode: "IDENTITY_101" });
    fireEvent.click(screen.getByRole("button", { name: "common.login" }));
    await waitFor(() => expect(mocks.socialLogin).toHaveBeenCalledTimes(2));
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "common.login" }),
      ).toBeEnabled(),
    );

    fireEvent.change(screen.getByLabelText("auth.mfaLabel"), {
      target: { value: "222222" },
    });
    mocks.socialLogin.mockResolvedValueOnce({
      accessToken: "access-token",
      refreshToken: "refresh-token",
    });
    fireEvent.click(screen.getByRole("button", { name: "common.login" }));

    await waitFor(() => expect(mocks.socialLogin).toHaveBeenCalledTimes(3));
    expect(mocks.socialLogin).toHaveBeenLastCalledWith({
      provider: "google",
      providerToken: "google-id-token",
      mfaCode: "222222",
    });
    expect(mocks.login).not.toHaveBeenCalled();
  });
});
