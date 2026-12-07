import { appFailure } from "@keel/core/errors";
import { defineForm, type FormState } from "@keel/form";
import {
  type DeviceRequest,
  deviceRequest,
  type UserCodeInput,
} from "@keel-notes/contracts/device";
import {
  createAsyncThunk,
  createListenerMiddleware,
  createSlice,
  type Middleware,
  type PayloadAction,
} from "@reduxjs/toolkit";

import { api } from "../../api.ts";
import type { AppDispatch, AppRootState } from "../../store.ts";
import { signedOut } from "../session/public.ts";

export type DeviceDecision = "approve" | "deny";

const CODE_MISSING = "Enter the code shown in your terminal.";
const CHECK_FAILED = "The code could not be checked.";
const DECIDE_FAILED = "Your answer could not be sent. Try again.";

export const deviceApi = api.injectEndpoints({
  endpoints: (build) => ({
    // A POST, because checking a code also reserves it for the person signed in.
    checkDeviceCode: build.mutation<DeviceRequest, UserCodeInput>({
      query: (body) => ({
        path: "/api/session/device/check",
        method: "POST",
        body,
        schema: deviceRequest,
      }),
    }),
    decideDevice: build.mutation<
      undefined,
      UserCodeInput & { decision: DeviceDecision }
    >({
      query: ({ decision, userCode }) => ({
        path: `/api/session/device/${decision}`,
        method: "POST",
        body: { userCode },
        empty: true,
      }),
    }),
  }),
});

/**
 * Where the page stands: asking for a code, asking the person what to do about
 * a code the server knows, or done.
 */
export type DeviceState =
  | { status: "entering" }
  | {
      status: "confirming";
      userCode: string;
      sending: DeviceDecision | null;
      error: string | null;
    }
  | { status: "done"; decision: DeviceDecision };

const initialState = { status: "entering" } as DeviceState;

export const deviceForm = defineForm<UserCodeInput>({
  name: "deviceForm",
  initialValues: { userCode: "" },
  validateOn: ["submit"],
  fields: {
    userCode: (value) => (value.trim() === "" ? CODE_MISSING : undefined),
  },
  onSubmit: async ({ values, dispatch, signal }) => {
    const appDispatch = dispatch as AppDispatch;
    const request = appDispatch(
      deviceApi.endpoints.checkDeviceCode.initiate(
        { userCode: values.userCode.trim() },
        { track: false },
      ),
    );
    signal.addEventListener("abort", () => request.abort(), { once: true });
    try {
      const found = await request.unwrap();
      // The person may have left the page while the answer was on its way.
      if (!signal.aborted) {
        appDispatch(codeChecked(found));
      }
    } catch (error) {
      return { submitError: appFailure(error, CHECK_FAILED).detail };
    }
    return undefined;
  },
});

export const deviceFormTarget = deviceForm.target(
  (state: { deviceForm: FormState<UserCodeInput> }) => state.deviceForm,
);

export const decideDevice = createAsyncThunk<
  void,
  DeviceDecision,
  { state: AppRootState; rejectValue: { detail: string } }
>(
  "device/decide",
  async (decision, thunkApi) => {
    const current = thunkApi.getState().device;
    if (current.status !== "confirming") {
      return thunkApi.rejectWithValue({ detail: DECIDE_FAILED });
    }
    try {
      await thunkApi
        .dispatch(
          deviceApi.endpoints.decideDevice.initiate(
            { decision, userCode: current.userCode },
            { track: false },
          ),
        )
        .unwrap();
    } catch (error) {
      return thunkApi.rejectWithValue({
        detail: appFailure(error, DECIDE_FAILED).detail,
      });
    }
  },
  {
    // One answer at a time: a second press while the first is out sends nothing.
    condition: (_decision, { getState }) => {
      const current = getState().device;
      return current.status === "confirming" && current.sending === null;
    },
  },
);

const device = createSlice({
  name: "device",
  initialState,
  reducers: {
    codeChecked: (
      _state,
      action: PayloadAction<DeviceRequest>,
    ): DeviceState => ({
      status: "confirming",
      userCode: action.payload.userCode,
      sending: null,
      error: null,
    }),
    deviceCleared: () => initialState,
  },
  extraReducers: (builder) => {
    builder.addCase(decideDevice.pending, (state, action) => {
      if (state.status === "confirming") {
        state.sending = action.meta.arg;
        state.error = null;
      }
    });
    // An answer that arrives after the page has moved on changes nothing.
    builder.addCase(decideDevice.fulfilled, (state, action): DeviceState => {
      return state.status === "confirming" && state.sending === action.meta.arg
        ? { status: "done", decision: action.meta.arg }
        : state;
    });
    builder.addCase(decideDevice.rejected, (state, action) => {
      if (state.status === "confirming" && !action.meta.condition) {
        state.sending = null;
        state.error = action.payload?.detail ?? DECIDE_FAILED;
      }
    });
    builder.addCase(signedOut, () => initialState);
  },
});

const { codeChecked, deviceCleared } = device.actions;
export const deviceReducer = device.reducer;

type DeviceView = { device: DeviceState };

export const selectDeviceStatus = (state: DeviceView): DeviceState["status"] =>
  state.device.status;

export const selectCheckedCode = (state: DeviceView): string | null =>
  state.device.status === "confirming" ? state.device.userCode : null;

export const selectSendingDecision = (
  state: DeviceView,
): DeviceDecision | null =>
  state.device.status === "confirming" ? state.device.sending : null;

export const selectDecisionError = (state: DeviceView): string | null =>
  state.device.status === "confirming" ? state.device.error : null;

export const selectDecision = (state: DeviceView): DeviceDecision | null =>
  state.device.status === "done" ? state.device.decision : null;

/** The code in the link, while the device page is open; null elsewhere. */
function linkedCode(state: unknown): string | null {
  const current = (state as AppRootState).router.current;
  return current?.name === "device"
    ? ((current.query as { user_code?: string }).user_code ?? "")
    : null;
}

export function createDeviceMiddleware(): Middleware {
  const listeners = createListenerMiddleware();
  // Opening the page, following another link or leaving it starts again. The
  // code in the link fills the field, and the person still has to send it.
  listeners.startListening({
    predicate: (_action, current, original) =>
      linkedCode(current) !== linkedCode(original),
    effect: (_action, listenerApi) => {
      listenerApi.dispatch(deviceForm.actions.cancelSubmit());
      listenerApi.dispatch(deviceForm.actions.reset());
      listenerApi.dispatch(deviceCleared());
      const code = linkedCode(listenerApi.getState());
      if (code) {
        listenerApi.dispatch(deviceForm.actions.fieldChanged("userCode", code));
      }
    },
  });
  listeners.startListening({
    actionCreator: signedOut,
    effect: (_action, listenerApi) => {
      listenerApi.dispatch(deviceForm.actions.reset());
    },
  });
  return listeners.middleware;
}
