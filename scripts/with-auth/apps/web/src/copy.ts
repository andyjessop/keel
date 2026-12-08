/**
 * Every word a person reads in the web client, in one place (rule K-28).
 *
 * Components, Redux messages, requirements and router titles import `copy` and
 * say `copy.<area>.<key>`. An area is a module or a root concern, grouped
 * inside by page, card or dialog. Values are plain strings, or small functions
 * where a sentence needs a number or a name. There is no translation layer.
 *
 * Wire values, error codes, route names, ids and class names stay in code; a
 * label chosen by a wire value is keyed by it. `index.html` keeps its own title.
 * A module copied into another app takes its area here with it.
 */
export const copy = {
  app: {
    /** Route titles, which become the document title. */
    title: {
      home: "Home",
      signIn: "Sign in",
      signUp: "Create an account",
      notFound: "Not found",
    },
    loading: "Loading",
    /** The heading of a route that failed, by the resolver's reason. */
    failure: {
      "not-found": "Not found",
      forbidden: "No access",
      unavailable: "Unavailable",
      error: "Something went wrong",
    },
  },

  notFound: {
    title: "This page could not be found",
    description: "Check the address and try again.",
  },

  session: {
    fields: {
      name: "Name",
      email: "Email",
      password: "Password",
    },
    validation: {
      nameMissing: "Enter your name.",
      emailMissing: "Enter your email address.",
      passwordMissing: "Enter your password.",
      passwordTooShort: "Use at least 8 characters.",
    },
    signIn: {
      heading: "Sign in",
      submitButton: "Sign in",
      signUpLink: "Create an account",
      failed: "You could not be signed in.",
    },
    signUp: {
      heading: "Create an account",
      submitButton: "Create account",
      signInLink: "Already have an account? Sign in",
      failed: "Your account could not be created.",
    },
    signOut: {
      button: "Sign out",
      failed: "You could not be signed out.",
    },
    check: {
      failed: "Your session could not be checked.",
    },
  },

  home: {
    welcome: (name: string | null) => (name ? `Welcome, ${name}` : "Welcome"),
  },
};
