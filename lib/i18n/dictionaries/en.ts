/**
 * Dizionario inglese.
 *
 * L'annotazione `: Dictionary` è il controllo che regge tutta la Fase 19: una
 * chiave mancante o un refuso in un nome fanno fallire la build, e una chiave in
 * più viene rifiutata dal controllo sugli oggetti letterali. Nessuna stringa può
 * restare indietro in silenzio quando l'italiano cresce.
 */

import type { Dictionary } from "./it";

export const en: Dictionary = {
	meta: {
		title: "Seichi",
		description:
			"Financial clarity. The way you level the ground before you build, Seichi helps you put your finances in order — calmly, clearly, in control.",
	},

	// "Seichi" e 整地 restano: sono il nome. Si traduce solo la riga che spiega.
	brand: {
		tagline: "financial clarity",
	},

	common: {
		save: "Save",
		cancel: "Cancel",
		delete: "Delete",
		edit: "Edit",
		close: "Close",
		back: "Back",
		notesCounter: "{n}/{max}",
		notesCounterLabel: "{n} of {max} characters",
		previousMonth: "Previous month",
		nextMonth: "Next month",
		continue: "Continue",
		confirm: "Confirm",
		done: "Done",
		saving: "Saving…",
		deleting: "Deleting…",
		loading: "Loading…",
		retry: "Try again",
		unavailable: "Not available",
		genericError: "Something went wrong. Please try again.",
		pageLoadFailed: "This page couldn't be loaded.",
		unknownError: "Unknown error",
		selectPlaceholder: "Select {field}",
		toggleVisibility: "Show or hide amounts",
		uncategorized: "Uncategorized",
	},

	announce: {
		transactionSaved: "Transaction saved.",
		transactionDeleted: "Transaction deleted.",
		recurringCreated: "Recurring rule created.",
		recurringSaved: "Recurring rule saved.",
		recurringDeleted: "Recurring rule deleted.",
		accountSaved: "Account saved.",
		accountArchived: "Account archived.",
		accountRestored: "Account restored.",
		accountDeleted: "Account deleted.",
		categorySaved: "Category saved.",
		categoryDeleted: "Category deleted.",
		goalSaved: "Goal saved.",
		goalDeleted: "Goal deleted.",
	},
	amountInput: {
		invalid: "This amount can't be read: use digits only, for example {example}",
		decimals: "At most two decimal places",
		noDecimals: "This currency has no decimals: enter a whole number",
		tooLarge: "The maximum amount is {max}",
	},

	nav: {
		label: "Main navigation",
		home: "Home",
		transactions: "Transactions",
		accounts: "Accounts",
		goals: "Goals",
		investments: "Investments",
		analytics: "Analytics",
		trips: "Trips",
		settings: "Settings",
		addTransaction: "New transaction",
	},

	// Le chiavi restano i valori del database — si traduce solo ciò che si legge.
	types: {
		entrata: "Income",
		spesa: "Expenses",
		risparmio: "Savings",
		investimento: "Investments",
		disinvestimento: "Divestments",
		abbonamento: "Subscriptions",
		trasferimento: "Transfers",
	},

	typesSingular: {
		entrata: "Income",
		spesa: "Expense",
		risparmio: "Saving",
		investimento: "Investment",
		abbonamento: "Subscription",
		/* No `trasferimento` here, nor in `newByType`: see it.ts. */
	},

	// issue #126 — maiuscola iniziale: era minuscola e un `capitalize` in CSS
	// la correggeva finché non ha rotto l'italiano maiuscolizzando anche la
	// seconda parola ("Nuova Entrata"). Tolto il CSS, va scritta qui.
	newByType: {
		entrata: "New income",
		spesa: "New expense",
		risparmio: "New saving",
		investimento: "New investment",
		abbonamento: "New subscription",
	},

	theme: {
		light: "light",
		dark: "dark",
		system: "system",
		label: "Theme",
		choices: { light: "Light", dark: "Dark", system: "System" },
		now: "now {theme}",
	},

	pwa: {
		offlineTitle: "You're offline",
		offlineDescription:
			"Nothing is shown until you're back online: no old numbers passed off as current.",
		offlineBack: "Back to home",
		offlineRetrying: "You're offline — retries on its own once you reconnect",
		updateAvailable: "A new version of Seichi is available",
		updateNeeded: "Reload to continue. Anything you haven't saved will need retyping.",
		updateReload: "Reload",
		installIosTitle: "Add Seichi to your Home Screen",
		installIosHint: "Tap Share, then “Add to Home Screen”.",
	},

	appLock: {
		unlockTitle: "Welcome back",
		enterPin: "Enter your PIN to open Seichi.",
		wrongPinTitle: "Incorrect PIN",
		wrongPin: "Wrong PIN, try again.",
		tryAgain: "Try again.",
		forgotPin: "Forgot your PIN?",
		signOutAndReset: "Sign out and sign in again",
		signOutFailed: "Couldn't sign you out. Check your connection and try again.",
		deleteKey: "Delete",

		unlockWithBiometric: "Unlock with biometrics",

		disclaimer:
			"Locks only the screen on this device, when you leave the app or the screen turns off for longer than the time you choose. It doesn't protect your data: your session stays the same, as with any app.",
		active: "Active",
		inactive: "Off",
		setPin: "Set PIN",
		changePin: "Change PIN",
		removePin: "Remove PIN",

		createTitle: "Create your PIN",
		createSubtitle: "Choose {length} digits you'll remember. You'll need it every time you open Seichi.",
		confirmTitle: "Confirm your PIN",
		confirmSubtitle: "Repeat the same {length} digits to set it.",
		mismatchTitle: "The PINs don't match",
		mismatchSubtitle: "The digits you entered differ from the first ones. Try again from the start.",
		doneTitle: "PIN set",
		doneSubtitle: "Seichi will now open with your {length}-digit PIN.",
		doneContinue: "Back to settings",

		saveErrorTitle: "Couldn't save your PIN",
		saveErrorSubtitle:
			"This device isn't allowing local data to be saved right now — this happens in private browsing. Try again, or turn it off.",

		currentTitle: "Enter your current PIN",
		currentSubtitle: "Confirm the PIN you use today to continue.",

		offSubtitle: "off",
		onSubtitle: "on · {length} digits",
		graceLabel: "require the PIN after",
		graceSeconds: { one: "{n} second", other: "{n} seconds" },
		graceMinutes: { one: "{n} minute", other: "{n} minutes" },

		howItWorksTitle: "what happens next",
		howItWorksStep1: "Choose {length} digits and confirm them once.",
		howItWorksStep2: "If you leave the app or the screen turns off for longer than the time you choose, you'll need the PIN when you come back.",
		howItWorksStep3: "If you forget your PIN, sign out and back in with your password.",

		activeDisclaimer:
			"Removing the PIN opens the app right away, with no lock screen. If you forget it, sign out and back in: your data stays put.",

		biometricOnSubtitle: "on",
		biometricOffSubtitle: "off",
		biometricUnavailable: "not available on this device",
		biometricInsecureContext: "requires a secure connection (https)",
		biometricEnableFailed: "Couldn't turn on biometric unlock. Please try again.",
		passkeyUserName: "seichi-lock",
		passkeyDisplayName: "Seichi lock",

		pinMissingTitle: "Your PIN is gone",
		pinMissing:
			"This device lost the PIN it had saved. Sign out and back in with your password: your data stays put.",
		computerUnavailable:
			"There's no PIN on a computer. The lock would cover the screen, but your numbers would still be readable through the browser's developer tools: here, Seichi is protected by your system's screen lock. The PIN is for phones and tablets.",
		computerExisting:
			"A PIN can no longer be set on a computer: your numbers would still be readable through the browser's developer tools, and here Seichi is protected by your system's screen lock. The one you have keeps working until you remove it.",
	},

	errors: {
		notAuthenticated: "Not signed in",
		nameRequired: "A name is required",
		nameTooLong: "That name is too long",
		invalidType: "Invalid type",
		invalidIcon: "Invalid icon",
		unsupportedLanguage: "Unsupported language",
		unsupportedCurrency: "Unsupported currency",
		noFileSelected: "No file selected",
		unsupportedFormat: "Unsupported format — use JPG, PNG or WebP",
		enterPassword: "Enter your password",
		amountMustBePositive: "The amount must be greater than zero",
		amountInvalid: "Invalid amount",
		notesTooLong: "The description is longer than {max} characters",
		invalidEmail: "Invalid email address",
		sameEmail: "That's already your current email",
		samePassword: "The new password must be different from the current one",
		wrongCurrentPassword: "Your current password is not correct",
		wrongPassword: "Incorrect password",
		emailMismatch: "That email doesn't match your account",
		authUnavailable: "Couldn't reach the authentication service. Try again in a moment.",
		tooManyAttempts: "Too many attempts. Wait a few minutes and try again.",
		weakPassword: "This password isn't strong enough: choose another one.",
		emailTaken: "This address is already used by another account.",
		avatarRemoveFailed: "Could not remove your profile photo. Please try again.",
		/** ⚠️ Frase propria, non quella dell'avatar — vedi la nota in it.ts. */
		receiptsRemoveFailed:
			"Could not remove your attached receipts. Your account was not deleted: please try again.",
		receiptsReadFailed: "Could not check the attached receipts, so nothing was deleted. Please try again.",
		categoryHasTransactions: {
			one: "This category has {n} linked transaction. Move or delete it before removing the category.",
			other: "This category has {n} linked transactions. Move or delete them before removing the category.",
		},
		categoryHasRecurring: {
			one: "This category has {n} recurring rule. Change its category or delete it in \"Recurring transactions\", then try again.",
			other: "This category has {n} recurring rules. Change their category or delete them in \"Recurring transactions\", then try again.",
		},
		categoryTypeLockedTransactions: {
			one: "This category has {n} linked transaction, so its type can't change. Create a new category of the type you need.",
			other: "This category has {n} linked transactions, so its type can't change. Create a new category of the type you need.",
		},
		categoryTypeLockedRecurring: {
			one: "This category has {n} recurring rule, so its type can't change. Create a new category of the type you need.",
			other: "This category has {n} recurring rules, so its type can't change. Create a new category of the type you need.",
		},
		rateLimit: {
			receipt: "You've uploaded a lot of receipts in the last hour. You can upload more {when}.",
			import: "You've imported a lot of files in the last 24 hours. You can import again {when}.",
			export: "You've downloaded a lot of CSV files in the last hour. You can download another {when}.",
			avatar: "You've changed your profile photo many times in the last hour. You can change it again {when}.",
			archive: "You've downloaded a lot of archives in the last 24 hours. You can download another {when}.",
		},
	},

	auth: {
		welcome: {
			lead: "Level the ground before you build.",
			createAccount: "Create your account",
			haveAccount: "Already have an account?",
			signIn: "Sign in",
		},

		signIn: {
			heading: "Sign in",
			email: "Email",
			password: "Password",
			forgotPassword: "Forgot your password?",
			submit: "Sign in",
			submitting: "Signing in…",
			noAccount: "Don't have an account?",
			signUp: "Sign up",
			or: "or",
			withGoogle: "Continue with Google",
			withFacebook: "Continue with Facebook",
			passwordReset: "Password updated. Sign in with the new one.",
		},

		signUp: {
			heading: "Create your account",
			firstName: "First name",
			lastName: "Last name",
			confirmPassword: "Confirm password",
			submit: "Create account",
			submitting: "Creating…",
			consentBefore: "I accept Seichi's ",
			consentTerms: "Terms of service",
			consentMiddle: " and ",
			consentPrivacy: "privacy policy",
			consentAfter: ".",
			requirementsLabel: "Password requirements",
			requirements: {
				length: "At least {n} characters",
				number: "At least one number",
				lowercase: "At least one lowercase letter",
				uppercase: "At least one uppercase letter",
				special: "At least one special character",
			},
			sentTitle: "Check your email",
			sentBefore: "We've sent a verification link to ",
			sentAfter: ". Open it to activate your account.",
			notArrived: "Didn't get it?",
			resend: "Send the link again",
			resending: "Sending…",
			resent: "Link sent again",
			resendWait: "in {s} s",
			otherAddress: "Use another address",
			spamHint: "Sometimes the first message lands in spam.",
			resentHint: "You can ask for another in a minute. Check your spam folder too.",
			alreadyConfirmed: "Already confirmed it?",
		},

		recovery: {
			linkExpired: "That link has expired or isn't valid. Ask for another.",
			requestAnother: "Ask for another link",
			title: "Recover your password",
			intro: "Enter your email and we'll send you a link to choose a new one.",
			sentTitle: "Check your email",
			sentDescription: "If that address is registered, we've sent you the link.",
			backToLogin: "Back to sign in",
			submit: "Send the link",
			sending: "Sending…",
			newPassword: "New password",
			confirmPassword: "Confirm password",
			reset: "Save the password",
			resetting: "Saving…",
			resetTitle: "Reset your password",
		},

		emailConfirmed: {
			title: "Email confirmed",
			description:
				"If you also got a confirmation on your old address, the change only takes effect once you've opened both links.",
			backToSettings: "Back to settings",
			failedTitle: "Confirmation failed",
			failedDescription:
				"That link is invalid or has expired. Try changing your email again from settings.",
			goToSettings: "Go to settings",
		},

		codeError: {
			title: "Sign-in failed",
			description: "That authentication link is invalid or has expired. Please try again.",
			backToLogin: "Back to sign in",
		},

		meta: {
			recover: "Recover your password — Seichi",
			reset: "Reset password — Seichi",
			emailConfirmed: "Email confirmed — Seichi",
		},

		errors: {
			wrongCredentials: "Incorrect email or password.",
			emailNotConfirmed: "Confirm your email address first: check your inbox.",
			alreadyRegistered: "An account with this email already exists. Try signing in.",
			signupDisabled: "Sign-ups aren't open right now.",
			acceptTerms: "You must accept the terms of service",
			passwordTooShort: "Your password must be at least {n} characters",
			passwordMismatch: "The passwords don't match",
		},
	},

	onboarding: {
		firstAccountName: "Main account",
		progress: "{step} of 3",
		progressLabel: "Progress",
		start: {
			heading: "Let's begin",
			description: "Two short choices, then Seichi is ready. You can change everything later.",
			prepareTitle: "What we'll set up",
			languageTitle: "Language and currency",
			languageNote: "The symbol and decimals of every amount",
			categoriesTitle: "Categories",
			categoriesNote: "The ones you'll use, from {n} suggestions",
			accountTitle: "A first account",
			accountNote: "\"{name}\", which you can rename in Accounts",
			cta: "Start",
		},
		preference: {
			heading: "Language and currency",
			languageTitle: "Language",
			currencyTitle: "Currency",
			currencyNote: "Decides the symbol and decimals of every amount.",
		},
		category: {
			heading: "Choose your categories",
			description: "The ones you'll use. You can add and remove them whenever you like.",
			cta: "Enter Seichi",
			count: { one: "{n} category", other: "{n} categories" },
			ctaNone: "Choose at least one category",
			resumeTitle: "Finish setting up",
			resumeText: "Your categories are missing: they show what you spend on and where your income comes from.",
			resumeAction: "Choose categories",
			needOne: "Choose at least one category.",
			groups: {
				entrata: "Income",
				spesa: "Expenses",
				risparmio: "Savings",
				investimento: "Investments",
				abbonamento: "Subscriptions",
			},
		},
	},

	// `title` è anche il nome scritto in categories.name: vedi it.ts.
	presetCategories: {
		stipendio: { title: "Salary", subtitle: "Monthly income" },
		freelance: { title: "Freelance", subtitle: "Self-employed work" },
		bonus: { title: "Bonus", subtitle: "Rewards and incentives" },
		regalo: { title: "Gift", subtitle: "Unexpected income" },
		rimborso: { title: "Refund", subtitle: "Reimbursed expenses" },

		alimentari: { title: "Groceries", subtitle: "Food and supermarket" },
		ristoranti: { title: "Restaurants", subtitle: "Bars and eating out" },
		trasporti: { title: "Transport", subtitle: "Car, trains, buses" },
		salute: { title: "Health", subtitle: "Appointments and medicine" },
		abbigliamento: { title: "Clothing", subtitle: "Clothes and accessories" },
		svago: { title: "Leisure", subtitle: "Free time" },
		casa_spesa: { title: "Home", subtitle: "Furniture and upkeep" },

		fondo_emergenza: { title: "Emergency fund", subtitle: "Your safety buffer" },
		vacanze: { title: "Holidays", subtitle: "Trips and stays" },
		obiettivo_casa: { title: "Home goal", subtitle: "Buying or renting" },
		elettronica: { title: "Electronics", subtitle: "Gadgets and devices" },

		etf: { title: "ETF", subtitle: "Index funds" },
		azioni: { title: "Stocks", subtitle: "Equity markets" },
		crypto: { title: "Crypto", subtitle: "Digital assets" },
		fondi: { title: "Funds", subtitle: "Actively managed" },

		streaming: { title: "Streaming", subtitle: "Video on demand" },
		musica: { title: "Music", subtitle: "Audio platforms" },
		palestra: { title: "Gym", subtitle: "Fitness and sport" },
		utenze: { title: "Utilities", subtitle: "Power, gas, internet" },
		affitto: { title: "Rent", subtitle: "Home and spaces" },
	},

	transactionTypes: {
		spesa: { label: "Expense", description: "Everyday purchases" },
		entrata: { label: "Income", description: "Salary, refunds, gifts" },
		risparmio: { label: "Saving", description: "Towards a goal" },
		investimento: { label: "Investment", description: "Markets, funds, portfolio" },
		abbonamento: { label: "Subscription", description: "Payments that repeat" },
		/** Vedi la nota in it.ts: la descrizione dice anche ciò che il tipo NON è. */
		disinvestimento: {
			label: "Divestment",
			description: "Sell: the capital returns to your account",
		},
		trasferimento: { label: "Transfer", description: "From one of your accounts to another" },
	},

	home: {
		greeting: {
			morning: "Good morning",
			afternoon: "Good afternoon",
			evening: "Good evening",
		},
		heroLabel: "Balance and flow",
		balanceNoteAll: "The sum of your active accounts' balances. Archived ones stay out.",
		balanceNoteTrips: "It includes what you owe or are owed in open trips.",
		balanceNoteOne: "This account's balance, today.",
		flowTitle: "Flow",
		parts: {
			income: "Income",
			expenses: "Spending",
			subscriptions: "Subscriptions",
		},
		savedTitle: "Put aside",
		savings: "Savings",
		investments: "Investments",
		analyticsTitle: "Analytics",
		trendSubtitle: "Flow over the last six months ({symbol})",
		trendAria: "Flow over the last six months: {values}",
		trendAriaHidden: "Flow over the last six months, amounts hidden",
		recentTitle: "Recent transactions",
		seeAll: "See all →",
		emptyTitle: "No transactions yet",
		emptyDescription: "Your latest five will show up here.",
		withReceipt: "With receipt",
	},

	firstSteps: {
		title: "First steps",
		progress: "{done} of {total}",
		dismiss: "Got it",
		stepsLabel: "The four steps",
		stepAria: "Step {n}: {label}",
		stepAriaDone: "Step {n}: {label}, done",
		stepAriaNext: "Step {n}: {label}, next",
		done: "Done",
		steps: {
			balance: {
				label: "Set your account's starting balance",
				why: "Balances on the Accounts page start from this number.",
				action: "Set the balance",
			},
			transaction: {
				label: "Record your first transaction",
				why: "Even one purchase from today: the month's Flow starts there.",
				action: "New transaction",
			},
			budget: {
				label: "Set a budget",
				why: "Even just one, on the month's expenses.",
				action: "Set a budget",
			},
			goal: {
				label: "Give a goal a target",
				why: "Choose how much you want to put aside, and by when.",
				action: "Choose a target",
			},
		},
		importLink: "Import a bank statement",
		finishedTitle: "First steps done",
		finishedText: "Balance, transactions, budget and target are set.",
		close: "Close",
	},

	trips: {
		title: "Trips",
		newTitle: "New trip",
		editTitle: "Edit trip",
		open: "Ongoing",
		closedTitle: "Closed",
		emptyTitle: "No trips yet",
		emptyDescription: "How much you can still spend, what to remember before you leave and, with company, who owes whom.",
		loadError: "Your trips could not be loaded.",
		tripLoadError: "The trip could not be loaded.",
		notFound: "This trip is no longer here.",
		since: "From {date}",
		seeAll: "See all",
		none: "No ongoing trips",
		owe: "You owe the group",
		owed: "You are owed",
		even: "All even",
		meEven: "You are even",
		oweShort: "you owe the group",
		owedShort: "you are owed",
		oweAmount: "You owe {amount}",
		owedAmount: "You are owed {amount}",
		me: "You",
		myShare: "Your share",
		addExpense: "Add expense",
		settleTitle: "To settle up",
		settleHint: "Tap a row once the money has changed hands.",
		noExpenses: "No expenses yet",
		entriesTitle: "Latest expenses",
		allTitle: "All expenses",
		showAll: "See all {n}",
		partOf: "of {amount}",
		cashTitle: "Cash",
		cashCost: "It cost you {amount}",
		cashNone: "Record an exchange or a withdrawal",
		group: "With the group",
		groupHint: "Tap to settle up",
		groupEvenHint: "What you spent together",
		groupTotal: "Spent in all",
		groupPaid: "You paid",
		groupGaveBack: "You already paid back",
		groupGotBack: "Already paid back to you",
		daysLeft: { one: "{n} day to go", other: "{n} days to go" },
		groupOwe: "you owe",
		groupOwed: "you are owed",
		paidByMe: "Paid by you",
		paidBy: "Paid by {name}",
		sharedBy: { one: "for one", other: "split {n} ways" },
		onlyMe: "just for you",
		onlyFor: "just for {name}",
		refund: "Repayment",
		moreTitle: "More",
		close: "Close the trip",
		closeReady: "All even: you can close it",
		closeAlone: "It stays here, to look back on",
		closeMissing: "{amount} still to settle",
		closedNote: "Trip closed: you can read it, not change it.",
		reopen: "Reopen the trip",
		reopenHint: "To add or fix an expense",

		form: {
			name: "Where to",
			nameHint: "For example Japan",
			from: "From",
			to: "To",
			noEnd: "Not sure yet",
			clearEnd: "Remove the return date",
			currency: "Local currency",
			budget: "How much you want to spend",
			budgetHint: "Optional. It covers your share of everything, including what you pay before leaving.",
			budgetPerDay: { one: "Just for you. That is {amount} for {n} day.", other: "Just for you. That is {amount} a day for {n} days." },
			subtitle: "You can change everything later",
			aloneHint: "Travelling alone? Leave just “You”.",
			people: "Who is coming",
			addPerson: "Add",
			personName: "Name of someone travelling with you",
			removePerson: "Remove {name}",
			create: "Create trip",
			save: "Save changes",
			delete: "Delete trip",
			deleteHint: "With all its expenses",
			deleteQuestion: "Delete {name}?",
			deleteImpact: {
				one: "{n} trip entry goes away, with the transactions it wrote in your accounts.",
				other: "{n} trip entries go away, with the transactions they wrote in your accounts.",
			},
			deleteEmpty: "It has no expenses yet.",
		},

		expense: {
			newTitle: "New expense",
			editTitle: "Edit expense",
			changeAmount: "Change amount",
			likeLast: "same rate as the last expense",
			likeThis: "at this expense's rate",
			likeCash: "from your cash",
			likeExchange: "same rate as the last exchange",
			cashShort: "more than the cash you recorded",
			cashLeft: "{amount} left.",
			cashAfter: "You will have {amount} left.",
			cashShortHint: "{amount} left: an exchange may be missing.",
			noRate: "You can enter what it cost you next",
			writeIn: "Enter in {currency}",
			whoPaid: "Who paid",
			forWhom: "For whom",
			each: "{amount} each",
			nobody: "Pick at least one person.",
			equal: "Equal shares",
			different: "Different amounts",
			partOf: "Share of {name}",
			partEmpty: "Enter {name}'s share, or untick them.",
			myPartEmpty: "Enter your share, or untick yourself.",
			allAssigned: "All {amount} assigned.",
			missing: "{amount} left to assign.",
			exceeding: "You assigned {amount} too much.",
			category: "Category",
			note: "Note",
			notePlaceholder: "For example dinner",
			date: "Date",
			homeAmount: "Amount in {currency}",
			homeHintLast: "From the last expense's rate. Correct it if it was different.",
			homeHintExchange: "From the last cash exchange. Correct it if it was different.",
			homeHintCash: "From the cash left. Correct it if it was different.",
			homeHintThis: "From this expense's rate. Correct it if it was different.",
			homeCharged: "What you were charged.",
			homeWorth: "What it is worth.",
			homeNext: "Next time I will suggest it.",
			save: "Save expense",
			saveChanges: "Save changes",
			delete: "Delete expense",
		},

		refundForm: {
			newTitle: "Repayment",
			editTitle: "Edit repayment",
			amount: "Amount",
			notePlaceholder: "For example bank transfer",
			hint: "A repayment is not an expense: your share is already in Spending.",
			save: "Save repayment",
			delete: "Delete repayment",
		},

		cash: {
			command: "I exchanged money",
			commandHint: "At an exchange office or an ATM",
			newTitle: "I exchanged money",
			editTitle: "Edit exchange",
			subtitle: "Enter the two amounts on the receipt.",
			given: "What you gave",
			givenHint: "Fees included.",
			received: "What you got",
			currency: "Currency",
			rate: "The real rate",
			rateHint: "Expenses paid with this cash will use it.",
			save: "Save exchange",
			delete: "Delete exchange",
			overspent: "An exchange may be missing",
			costSpent: "Their cost is already all in the expenses",
			entry: "Money exchanged",
		},

		budget: {
			left: "You can still spend",
			over: "Over budget by",
			spent: "You spent",
			note: "Your budget minus your share of the expenses. Money you advanced for others does not count: it comes back.",
			spentNote: "Your share of the trip's expenses, including the ones others paid.",
			spentAmount: "{amount} spent",
			of: "of {amount}",
			perDayBefore: { one: "A day, for {n} day", other: "A day, for {n} days" },
			perDayUntil: "A day, until {date}",
			perDayLast: "For today, the last day",
			set: "Decide how much to spend",
			leftShort: "left to spend",
			overShort: "over budget",
			spentShort: "spent",
		},

		spending: {
			title: "Your spending",
			chart: "Your spending day by day",
			today: "Today, {date}",
			before: "Before leaving",
			after: "After returning",
		},

		limit: {
			command: "Set a limit",
			newTitle: "A limit",
			editTitle: "Edit limit",
			category: "Category",
			amount: "No more than",
			whole: "In all",
			perDay: "A day",
			how: "How it counts",
			total: "That is {amount} in all.",
			hint: "The bar changes colour when you get close. Nothing is blocked.",
			left: "Limit {total} · {left} left",
			over: "Limit {total} · {amount} over",
			reached: "Limit {total} · reached",
			each: "{amount} a day",
			save: "Save limit",
			delete: "Remove limit",
			exists: "This category already has a limit.",
			saved: "Limit saved.",
			deleted: "Limit removed.",
		},

		tasks: {
			remember: "To remember",
			gifts: "Gifts to bring",
			titleAll: "Reminders",
			progress: "{done} of {total}",
			addRemember: "Add something",
			addGift: "Add a gift",
			add: "Add",
			dueBy: "By {date}",
			forPerson: "For {name}",
			editRemember: "To remember",
			editGift: "Gift",
			title: "What",
			due: "By when",
			noDue: "No date",
			clearDue: "Remove the date",
			person: "For whom",
			personPlaceholder: "Optional",
			save: "Save changes",
			delete: "Delete",
			titleInvalid: "Write something, {max} characters at most.",
			saved: "Reminder saved.",
			deleted: "Reminder deleted.",
			added: "Added: {title}.",
			notSaved: "Not saved: {titles}",
		},

		stops: {
			title: "Stops",
			seeAll: "See all {n}",
			seeFew: "See the stops",
			today: "Today",
			next: "Next",
			noLodging: "No place to stay yet",
			start: "Add the stops",
			startHint: "Where you're going, and when",
			emptyTitle: "Where to?",
			emptyDescription: "Write the places and the days: you'll find them in order, and on the map.",
			addFirst: "Add the first stop",
			add: "Add a stop",
			none: "No stops.",
			night: "night {n} of {total}",
			nights: { one: "{n} night", other: "{n} nights" },
			dayTrip: "day trip",
			leaving: "leaving today",
			before: { one: "Starts {n} day before the trip", other: "Starts {n} days before the trip" },
			after: { one: "Ends {n} day after the trip", other: "Ends {n} days after the trip" },
			newTitle: "New stop",
			editTitle: "Edit stop",
			place: "Where",
			placeHint: "For example Kyoto",
			lodging: "Where you're staying",
			arrival: "How you get there",
			modes: "Means of travel",
			mode: { treno: "Train", aereo: "Plane", autobus: "Bus", auto: "Car", traghetto: "Ferry", piedi: "On foot" },
			byMode: { treno: "By train", aereo: "By plane", autobus: "By bus", auto: "By car", traghetto: "By ferry", piedi: "On foot" },
			notes: "Notes",
			optional: "Optional",
			pickDate: "Pick a day",
			proposedTrip: "Suggested: the trip's dates.",
			proposedAfter: "Suggested: from the end of {place} to the end of the trip.",
			proposedFree: "Suggested: the first days without a stop.",
			covered: "Every day of the trip already has a stop: pick the dates yourself.",
			search: {
				found: { one: "{n} place found", other: "{n} places found" },
				none: "No place with this name",
				failed: "The search is not responding",
				asIs: "Use “{text}” as it is",
				asIsHint: "It stays in the list, not on the map",
				source: "Search {service} · data {data}",
				onMap: "On the map: {country}.",
				onMapPlain: "On the map.",
				offMap: "Not on the map: tap the field and pick a place.",
			},
			offMap: "Not on the map",
			noneOnMap: "No stop is on the map",
			noneOnMapHint: "Edit one and pick the place from the ones found",
			directions: {
				from: "From {from} to {to}",
				travel: "How you travel",
				by: { transit: "Transit", driving: "Car", walking: "On foot" },
				open: "Directions in Google Maps",
			},
			map: {
				title: "The stops on the map",
				hands: "Map: arrow keys move it, + and − zoom in and out",
				handsTilted: "3D map: arrow keys move it, + and − zoom in and out, Shift and the arrow keys turn and tilt it",
				open: "Open the map full screen",
				back: "Back to the stops",
				all: "Show all the stops",
				tilt: "3D",
				tiltName: "3D map",
				tiltHint: "Turn it and tilt it with two fingers",
				reliefFailed: "The terrain is not responding: there are no mountains for now.",
				count: { one: "{n} stop on the map", other: "{n} stops on the map" },
				hint: "Tap a number to go there",
				pin: "Stop {n}, {place}",
				pinToday: "Stop {n}, {place}, today",
				kind: "Map type",
				kinds: { mappa: "Map", satellite: "Satellite", rilievo: "Terrain", trasporti: "Transit" },
				kindKept: "It opens like this next time.",
				linesNear: "Zoom in to see the lines.",
				kindFailed: "{kind} is not responding: you get the plain map for now.",
				failed: "The map is not responding",
				unsupported: "The map can't be shown here",
				unsupportedHint: "This browser can't draw it. The stops stay in the list.",
				listStays: "The stops stay in the list",
				data: "data",
				photos: "Imagery",
				relief: "Terrain",
			},
			maps: "Open in Google Maps",
			expense: "Record the cost of the stay",
			expenseHint: "Opens with the name and date filled in",
			save: "Save stop",
			delete: "Delete stop",
			deleteHint: "The trip's expenses stay",
			placeInvalid: "Write where, {max} characters at most.",
			tooLong: "{max} characters at most.",
			datesOrder: "It ends before it starts",
			saved: "Stop saved.",
			deleted: "Stop deleted.",
		},

		pay: {
			how: "What you paid with",
			howReceived: "How you got it",
			howGiven: "How you gave it",
			card: "Card",
			transfer: "Account",
			cash: "Cash",
			account: "Account",
			on: "Account: {name}",
			change: "Change",
			newCash: "Seichi keeps your cash in a “Cash” account, among your accounts.",
			noCard: "You have no other account: add one in Accounts.",
		},

		announce: {
			cashSaved: "Exchange saved.",
			cashDeleted: "Exchange deleted.",
			tripSaved: "Trip saved.",
			tripDeleted: "Trip deleted.",
			tripClosed: "Trip closed.",
			tripReopened: "Trip reopened.",
			expenseSaved: "Expense saved.",
			expenseDeleted: "Expense deleted.",
			refundSaved: "Repayment saved.",
			refundDeleted: "Repayment deleted.",
		},

		errors: {
			saveFailed: "It could not be saved. Try again.",
			/** Il viaggio c'è già: chi legge non deve rifarlo. */
			budgetFailed: "The trip is saved, the budget is not. Try again.",
			deleteFailed: "It could not be deleted. Try again.",
			nameRequired: "Enter a name, 50 characters at most",
			datesOrder: "The return is before the departure",
			closed: "This trip is closed: reopen it to change it.",
			notEven: "You are not even yet: record the repayments first.",
			personHasExpenses: "Someone with expenses in the trip cannot be removed.",
			accountLocked: "This account belongs to a trip: only the trip's expenses can move it.",
			movementLocked: "This transaction is part of a trip: change it from the trip expense.",
			accountManaged: "This account is managed by its trip: change it from there.",
			currencyLocked: "You can't change currency while a trip is open: its expenses are already converted into the current one. Close the trip first: you can from the day it starts.",
			otherCurrency: "You have changed currency since this trip was created: to reopen it, set the previous one again in Settings.",
			noReceipts: "Receipts can't be attached to a trip transaction.",
		},
	},

	accounts: {
		title: "Accounts",
		loadError: "Could not load your accounts.",

		all: "All accounts",
		manage: "Manage accounts",

		fieldLabel: "Account",
		balanceHeading: "Balance",
		activeCount: { one: "{n} active account", other: "{n} active accounts" },
		balanceNoteOne: "What this account holds now: its opening balance plus its transactions.",
		initialBalanceLine: "Opening balance {amount}",

		archivedTitle: "Archived",
		archivedHint: "Not in the balance. Their transactions stay.",
		archivedNote: "Archived: not in the balance.",
		reactivate: "Reactivate",
		emptyMovements: "No transactions on this account yet",

		types: {
			corrente: "Current",
			contanti: "Cash",
			risparmio: "Savings",
			investimento: "Investment",
		},
		typeless: "Account",

		newTitle: "New account",
		editTitle: "Edit account",
		name: "Account name",
		namePlaceholder: "e.g. Current account, Cash…",
		color: "Colour",
		colors: {
			blue: "Blue",
			green: "Green",
			gold: "Gold",
			purple: "Purple",
			red: "Red",
		},
		type: "Type",
		initialBalance: "Opening balance",
		negativeBalance: "Negative balance",
		initialBalanceHint: "Where the account starts. It isn't income or spending.",
		initialBalanceEditHint: "Changing it moves the balance. It creates no income or spending.",
		save: "Save account",
		saving: "Saving…",

		archive: "Archive account",
		archiveHint: "Leaves the balance. You can restore it any time.",
		archiveLastHint: "It's your only active account.",
		archiveQuestion: "Archive “{name}”?",
		archiveBody: "It disappears from the pickers. Its transactions and history stay.",

		/** ⚠️ Visible ONLY at zero transactions (issue #62) — see the note in it.ts. */
		delete: "Delete account",
		deleteHint: "It has no transactions. It can't be undone.",
		deleteQuestion: "Delete “{name}”?",
		deleteBody: "It has no transactions: deleting it loses nothing, but it can't be undone.",

		emptyTitle: "No accounts yet",
		emptyDescription: "Add an account to know where your money actually is.",
		listHint: "Tap an account to see its transactions, edit it or archive it.",

		errors: {
			nameRequired: "Give the account a name.",
			invalidColor: "That colour is not valid.",
			none: "You need an account before you can record a transaction. Create one from the accounts page.",
			saveFailed: "Could not save the account. Please try again.",
			nameTooLong: "The name can be at most 50 characters.",
			notFound: "Account not found.",
			lastAccount:
				"This is your only active account, and every transaction has to belong to one.",
			hasRecurring: {
				one: "There is {n} active recurring rule on this account. Move it to another account or pause it, then try again.",
				other: "There are {n} active recurring rules on this account. Move them to another account or pause them, then try again.",
			},
			/** ⚠️ Different from `lastAccount`: see the note in it.ts. */
			hasMovements: "This account has linked transactions: it can't be deleted. You can archive it.",
		},
	},

	transactions: {
		title: "Transactions",
		loadError: "Could not load your transactions.",
		modalNew: "New transaction",
		modalEdit: "Edit transaction",
		modalTypeQuestion: "What kind of transaction do you want to record?",
		typeGroups: {
			flow: "In your flow",
			setAside: "Put aside",
			between: "Between your accounts",
		},

		form: {
			amount: "Amount",
			category: "Category",
			description: "Description",
			descriptionPlaceholder: "e.g. Trainline, Tesco…",
			changeAmount: "Change the amount",
			deleteDigit: "Delete",
			date: "Date",
			// "Source/Destination account", not "From/To account": the placeholder is
			// `Select {field}`, so "To account" produced "Select to account". See it.ts.
			fromAccount: "Source account",
			toAccount: "Destination account",
			noDestination: "None",
			moveTo: "Move to an account",
			destinationHint: "The money really moves to that account, and the goal still moves forward.",
			repeat: "Repeat",
			editRule: "Edit the recurring rule",
			editRuleHint: "Changes to the rule apply to upcoming transactions: this one stays as it is.",
			receiptsNotOnRule:
				"Receipts attach to individual transactions, not to a recurring rule: open them from the list once they are generated.",
			receiptsNotOnTransfer:
				"A transfer has no receipts: the photos you picked won't be attached. Go back to another type to find them again.",
			saveChanges: "Save changes",
			createRecurring: "Create recurring rule",
			ruleSavedNotGenerated:
				"Recurring rule saved, but the transaction already due wasn't recorded. We'll try again tonight; if it fails, you'll get a notification.",
			save: "Save transaction",
			deleteConfirm: "Confirm deletion",
			delete: "Delete transaction",
		},
		emptyTitle: "No transactions yet",
		emptyDescription: "Your income and spending will show up here from the first transaction.",
		importAction: "Import a bank statement",
		emptyFilteredTitle: "No transactions match these filters",
		emptyFilteredDescription:
			"Try widening the period, or picking a different account or type.",
		searchPlaceholder: "Search transactions",
		/** ⚠️ Era "All": ambiguo accanto al filtro categoria — vedi la nota in it.ts. */
		filterAll: "All types",
		filterAllCategories: "All categories",
		clearSearch: "Clear search",
		filtersTitle: "Filters",
		filterNames: {
			period: "Period",
			account: "Account",
			type: "Type",
			category: "Category",
		},
		filterChipLabel: "{name}: {value}",
		resetFilters: "Clear filters",
		loadMore: "Load more",
		refreshFailed: "Couldn't refresh the list: what you see may be out of date.",
		/** ⚠️ Righe guardate, non risultati trovati — vedi la nota in it.ts. */
		searchScanLimit:
			"Search looked at the {n} most recent transactions in this period. Narrow the period to search further back.",
		periods: {
			"7d": "7 days",
			"30d": "30 days",
			mese: "This month",
			"3m": "3 months",
			anno: "This year",
			tutto: "All time",
		},
	},

	goals: {
		title: "Goals",
		loadError: "Could not load your goals.",
		notFound: "Goal not found.",
		progress: "{pct}% of targets",
		emptyTitle: "No goals yet",
		emptyDescription: "Give a name and a target to what you are setting money aside for.",
		create: "Create goal",
		noDeadline: "No deadline",
		reachedSection: "Reached",
		recentDeposits: "Recent deposits",
		noDeposits: "No deposits to your goals yet.",
		depositsLoadError: "Couldn't load the deposits.",
		ofTarget: "{pct}% of {target}",
		/** Due forme uguali: in inglese non c'è un articolo da accordare. */
		reachedOn: "Reached on {date}",
		reachedOnElided: "Reached on {date}",
		deadline: "Due: {date}",
		/** Due forme uguali: in inglese l'importo non si accorda con niente. */
		remaining: { one: "{amount} to go", other: "{amount} to go" },
		saved: "Saved",
		savedNote: "The sum of the deposits to this goal.",
		deposits: "Deposits",
		emptyDeposits: "No deposits yet",

		editTitle: "Edit goal",
		newTitle: "New goal",
		nameLabel: "Name",
		namePlaceholder: "e.g. Trip to Japan",
		nameRequired: "Enter a name",
		targetLabel: "Target (optional)",
		amountInvalid: "Enter a valid amount",
		dateLabel: "Deadline (optional)",
		clearDate: "Remove the deadline",
		iconLabel: "Icon",
		saveChanges: "Save changes",
		saveFailed: "Could not save the goal. Try again.",
		delete: "Delete goal",
		deleteHint: "Along with its deposits. This can't be undone.",
		deleteQuestion: "Delete “{name}”?",
		deleteFailed: "Could not delete the goal. Try again.",
		deleteImpact: {
			zero: "There are no deposits to delete.",
			one: "{n} deposit of {amount} will be deleted too: account balances go back as if it had never been made.",
			other: "{n} deposits totalling {amount} will be deleted too: account balances go back as if they had never been made.",
		},
		deleteImpactUnknown:
			"All deposits to this goal and the recurring rules that fund it will be deleted too: account balances go back as if the deposits had never been made.",
		deleteImpactRules: {
			one: "The recurring rule that funds it will be deleted too.",
			other: "The {n} recurring rules that fund it will be deleted too.",
		},
	},

	investments: {
		title: "Investments",
		loadError: "Could not load your investments.",
		emptyTitle: "No investments yet",
		emptyTitleAccount: "No investments in this account",
		emptyDescription: "Add a transaction of type {type}: here you'll see how much you put in, and where.",
		/** ⚠️ Non è il valore di mercato: vedi la nota in it.ts. */
		capital: "Capital contributed",
		capitalNote: "Purchases minus sales: not the market value, which Seichi doesn't know.",
		monthlyPurchases: "Purchases this month {amount}",
		negativeNote: "You sold for more than you put in: the difference is gain.",
		positions: "Positions",
		byTypeTitle: "By asset class",
		recent: "Purchases and sales",
		recentLoadError: "Could not load your purchases.",
		noRecent: "No purchases or sales yet.",
		types: {
			etf: "ETF",
			azioni: "Stocks",
			obbligazioni: "Bonds",
			crypto: "Crypto",
			altro: "Other",
		},
	},

	analytics: {
		title: "Analytics",
		loadError: "We couldn't load your analytics.",
		// "Flow", same word as the home card: it is the same number. See it.ts.
		netFlow: "Flow",
		flowPeriods: {
			settimana: "last 7 days",
			tutto: "all time",
		},
		firstPeriod: {
			settimana: "Your first week",
			mese: "Your first month",
			anno: "Your first year",
		},
		compareTo: {
			settimana: "vs the 7 days before",
			mese: "vs the same days last month",
			anno: "vs the same days last year",
		},
		tabs: {
			settimana: "Week",
			mese: "Month",
			anno: "Year",
			tutto: "All",
		},
		legendIncome: "Income",
		legendExpenses: "Money out",
		trendTitle: "Income and money out",
		trendUnit: {
			settimana: "day by day",
			mese: "last six months",
			anno: "month by month",
			tutto: "year by year",
		},
		columnLabel: "{name}: income {income}, money out {expenses}",
		spendingByCategory: "Spending by category",
		showAllCategories: "Show all categories",
		spendingLabel: "Expenses",
		noSpending: "No spending {window}",
		windows: {
			settimana: "this week",
			mese: "this month",
			anno: "this year",
			tutto: "ever",
		},

		fixedOutflowsTitle: "Fixed outflows this month",
		fixedOutflowsAllAccounts: "Across all accounts",
		fixedOutflowsHint: "Subscriptions and scheduled payments",

		report: {
			title: "Report",
			print: "Print",
			generatedOn: "generated on {date}",
			flowExplain: "income minus outgoings for the period — not the balance of your accounts",
			trendTitle: "Trend",
		},
	},

	/** ⚠️ "Receipts" per chi legge, "attachment" nel codice — vedi la nota in it.ts. */
	attachments: {
		title: "Receipts",
		add: "Add receipt",
		hint: "JPG, PNG or WebP · {max} MB max",
		count: { one: "{n} receipt", other: "{n} receipts" },
		remove: "Remove",
		open: "Open full screen",
		viewer: "Receipt",
		uploading: "Uploading…",
		missing: "File unavailable",
		errors: {
			tooLarge: "That image is over {max} MB. Pick a lighter one.",
			notSaved: "Could not attach the receipt to this transaction.",
			loadFailed: "Could not load the receipts. Please try again.",
			removeFailed: "Could not remove the receipt. Please try again.",
		},
	},

	budget: {
		variableSpending: "Variable spending",
		limitPerMonth: "Limit per month",
		none: "None",
		limitAriaLabel: "Monthly limit for variable spending",
		fixedOutflows: "Fixed outflows",
		fixedOutflowsNote: "This month's subscriptions, already recorded or still to be generated. They are outside the limit.",
		amountMustBePositive: "Enter an amount greater than zero",
		readFailed: "Could not read your budget. Please try again.",
		/** ⚠️ Vedi it.ts: una scrittura fallita deve dirlo quanto una lettura. */
		saveFailed: "Could not save your budget. Please try again.",

		/** ⚠️ Mai "salary": vedi la nota in it.ts. Sono TUTTE le entrate del mese. */
		available: "Available",
		availableNote: "This month's income minus fixed outflows.",
		/** ⚠️ Vedi it.ts: nei primi giorni del mese è il caso normale, non un guasto. */
		availableNoIncome: "No income recorded this month",
		useAvailable: "Use what's available as the limit: {amount}",
		useAvailableHint: "What's left after fixed outflows. A ceiling, not advice.",

		sectionTitle: "Budget",
		variableExpenses: "Variable spending",
		/** ⚠️ "fixed OUTFLOWS": vedi la nota in it.ts — "fixed" da solo non dice cosa. */
		fixedThisMonth: "fixed outflows this month {amount}",
		acrossAllAccounts: "Across all accounts: a budget doesn't belong to one account.",
		ofLimit: " of {amount}",
		overBy: ", over by {amount}",
		showAll: "Show all budgets",
	},

	/** Il coach (Fase 24b). Vedi la nota in it.ts: qui è tutta cornice. */
	coach: {
		bubbleLabel: "Open the coach",
		title: "Coach",
		subtitle: "What your numbers say",
		close: "Close",
		loading: "Looking at your numbers…",
		readFailed: "I can't read your numbers. Try again in a moment.",
		hint: "Tap a question",
		/** ⚠️ Vedi it.ts: compare solo con un filtro conto attivo sulla home. */
		acrossAccounts: "These numbers cover every account, not just the one you selected.",
		opening: {
			available:
				"This month you took in {income} and have {fixed} of expected fixed outflows: {available} is left for variable spending.",
			alreadySpent: "You have already spent {spent} on variable expenses.",
			availableNoIncome:
				"No income recorded this month yet, while {fixed} of fixed outflows are expected. The picture clears up once the first one lands.",
			availableShort:
				"This month you took in {income}, but expected fixed outflows are {fixed}: they exceed it by {gap}.",
			/** ⚠️ Percentuale fra parentesi per simmetria con it.ts, dove l'articolo
			 *  davanti a una cifra variabile si rompe da solo. Qui non servirebbe —
			 *  ed è precisamente il motivo per cui il difetto si vede solo in
			 *  italiano. */
			savingsRate:
				"Between savings and investments you are setting aside {amount} out of {income} that came in ({pct}%).",
			savingsRateNone:
				"You have not set anything aside this month yet, in savings or investments.",
			/** ⚠️ Vedi it.ts: «so far» contro «all of last month» dichiara che il
			 *  confronto mette un mese parziale accanto a uno intero. */
			flowSoFar: "So far this month's flow is {flow}, against {previous} for all of last month.",
		},
		questions: {
			available: "What have I got left?",
			budget: "How are my budgets doing?",
			goals: "Where are my goals?",
			fixed: "How much do fixed outflows weigh?",
		},
		answers: {
			available:
				"Income {income} minus expected fixed outflows {fixed}: {available} left. You have already spent {spent} on variable expenses.",
			availableNoIncome:
				"With no income recorded there is nothing to work out yet: so far there are only {fixed} of expected fixed outflows.",
			availableShort:
				"Income {income} minus expected fixed outflows {fixed}: {gap} short. You have already spent {spent} on variable expenses.",
			budgetNone:
				"You have not set any limit. The global one lives in settings, the per-category ones in the category form.",
			budgetGlobal: "On the global limit you have spent {spent} of {amount}.",
			budgetOver: "You have gone over the limit on: {names}.",
			budgetNear: "You are getting close to the limit on: {names}.",
			budgetOk: "No category is near its limit.",
			goalsNone: "You have no active savings goals.",
			goalsNoTarget: "Your goals have no target set: you have {amount} put aside.",
			goalsAllDone: "You have reached all of your goals.",
			goalsClosest: "The closest is {name}: {saved} of {target}, {missing} to go.",
			fixed:
				"Expected fixed outflows are {fixed} out of {income} that came in this month ({pct}%).",
			fixedNoIncome:
				"Expected fixed outflows are {fixed}. With no income recorded, saying what share they are would mean nothing.",
		},
	},

	jobHealth: {
		recurring: {
			rowLabel: "Automations stopped",
			title: "Recurring transactions are not being recorded",
			hint: "Scheduled transactions may be missing and your totals incomplete. You can add them manually in the meantime.",
		},
		notifications: {
			rowLabel: "Alerts out of date",
			title: "Some alerts may be missing",
			hint: "Your transactions are recorded correctly — it is the budget and goal alerts that were not generated.",
		},
		lastOk: "Last successful check: {when}.",
		never: "No run has been recorded.",
		withError: "The last run ended with an error.",
	},

	frequencies: {
		settimanale: { label: "Weekly", recur: "Every week" },
		mensile: { label: "Monthly", recur: "Every month" },
		annuale: { label: "Yearly", recur: "Every year" },
	},

	budgetPeriods: {
		settimanale: { label: "Weekly", suffix: "/ week", window: "this week" },
		mensile: { label: "Monthly", suffix: "/ month", window: "this month" },
		annuale: { label: "Yearly", suffix: "/ year", window: "this year" },
	},

	icons: {
		all: "All icons",
		title: "Choose an icon",
		search: "Search",
		searchPlaceholder: "E.g. gym, cat, train",
		clearSearch: "Clear search",
		noResults: "No icons for “{query}”",
		results: { one: "{n} icon found", other: "{n} icons found" },
	},

	categories: {
		loadError: "Could not load your categories.",
		deleteTitle: "Delete category",
		deleteQuestionBefore: "Delete ",
		deleteQuestionAfter: "? This cannot be undone.",

		editTitle: "Edit category",
		newTitle: "New category",
		nameLabel: "Name",
		namePlaceholder: "e.g. Gym",
		nameRequired: "Enter a name",
		typeLabel: "Type",
		iconLabel: "Icon",
		saveChanges: "Save changes",
		create: "Create category",

		budgetLabel: "Budget limit (optional)",
		budgetPeriod: "Limit period",
		budgetPlaceholder: "e.g. 250",
		budgetMustBePositive: "The budget limit must be an amount greater than zero",
		budgetHintExisting:
			"Clear the field to remove the limit: past periods stay as they were.",
		budgetHintNew: "Leave empty to set no limit.",
		budgetReadFailed:
			"Could not read this category's budget limit. Close and reopen to try again.",
	},

	recurring: {
		loadError: "Could not load your recurring payments.",
		emptyTitle: "No recurring payments",
		emptyDescription:
			"Your subscriptions and scheduled payments will show up here as soon as you add one.",
		addAction: "Add recurring",
		count: {
			one: "{n} scheduled payment",
			other: "{n} scheduled payments",
		},
		paused: "paused",
		pause: "pause",
		resume: "resume",
		edit: "edit",
		delete: "delete",
		deleteTitle: "Delete recurring rule",
		deleteBody: "This stops future generations. Transactions already created stay. Continue?",
		resumeArchivedAccount:
			"This rule's account is archived. Change the account from \"edit\", then resume it.",
		toggleFailed: "The rule could not be updated. Please try again.",
		deleteFailed: "The rule could not be deleted. Please try again.",

		editTitle: "Edit recurring rule",
		amount: "Amount",
		category: "Category",
		noCategory: "No category",
		frequency: "Frequency",
		nextDate: "Next date",
		description: "Description",
		descriptionPlaceholder: "Optional",
		saveChanges: "Save changes",
	},

	account: {
		profile: {
			uploading: "Uploading…",
			replacePhoto: "Replace photo",
			uploadPhoto: "Upload a photo",
			photoHint: "JPG, PNG or WebP — {max} MB maximum",
			removePhoto: "Remove photo",
			imageTooLarge: "The image cannot be larger than {max} MB",
			uploadFailed: "Upload failed. Please try again.",
			removeFailed: "Could not remove the photo. Please try again.",
			saveFailed: "Could not save. Please try again.",
			nameSection: "Name",
			namePlaceholder: "What should we call you",
			nameUpdated: "Name updated",
		},

		email: {
			confirmIdentity: "Confirm your identity",
			currentEmail: "Current email",
			password: "Password",
			verifying: "Verifying…",
			newEmailIntro: "Enter your new email",
			newEmailPlaceholder: "New email",
			sendRequest: "Send request",
			sending: "Sending…",
			sentTitle: "Check your email",
			sentDescription:
				"We've sent you a confirmation link. For security, Supabase may also ask you to confirm from your current inbox: the change only takes effect afterwards.",
		},

		password: {
			current: "Current password",
			new: "New password",
			confirm: "Confirm new password",
			update: "Update password",
			updating: "Updating…",
			updatedTitle: "Password updated",
		},

		passwordCommon: {
			show: "Show password",
			hide: "Hide password",
			tooShort: "Your password must be at least {min} characters",
			mismatch: "The passwords don't match",
			strength: {
				0: "too short",
				1: "weak",
				2: "medium",
				3: "strong",
			},
		},

		delete: {
			warning:
				"This action is permanent. You will lose your transactions, goals, categories and recurring rules forever — everything. There is no way to recover your data afterwards.",
			typeEmail: "Type your email address to confirm",
			emailPlaceholder: "your email address",
			deleteForever: "Delete permanently",
			deleting: "Deleting…",
		},
	},

	profileMenu: {
		settings: "Settings",
		signOut: "Sign out",
		darkMode: "Dark mode",
	},

	notifications: {
		loading: "Loading…",
		empty: "No notifications",
		justNow: "just now",
		title: "Notifications",
		bellUnread: { one: "Notifications, {n} unread", other: "Notifications, {n} unread" },
		markAllRead: "mark all as read",
		retry: "try again",
		emptyDescription: "Alerts about budgets, goals and upcoming renewals show up here.",
		showAll: "show all",
		showLess: "show less",
		messages: {
			budgetExceeded: 'Budget "{category}" exceeded',
			budgetNearLimit: 'Budget "{category}" almost used up',
			globalExceeded: "Variable spending limit exceeded",
			globalNearLimit: "Variable spending limit almost reached",
			spentOf: "You've spent {spent} of {amount}",

			goalReached: 'Goal "{goal}" reached',
			goalHalfway: 'Goal "{goal}" halfway there',
			savedOf: "You've set aside {saved} of {target}",

			renewal: 'Renewal "{name}" {when}',
			renewalUndated: 'Renewal "{name}"',
			renewalFallbackName: "subscription",
			renewalAmount: "{amount} due",
			renewalAmountPast: "{amount} was due",

			recurringSkipped: 'Recurring transaction "{name}" not recorded',
			recurringSkippedUnnamed: "A recurring transaction wasn't recorded",
			recurringSkippedBody: "{amount} on {date}: we'll retry every night. Check the rule.",
			recurringSkippedBodyUndated: "{amount}: we'll retry every night. Check the rule.",

			recurringGenerated: {
				one: "{n} recurring transaction recorded",
				other: "{n} recurring transactions recorded",
			},

			fallback: "Notification",
		},
	},

	settings: {
		title: "Settings",
		pinPhoneOnly: "On phone and tablet",
		editEmail: "Change email",
		email: "Email",
		profilePhoto: "Profile photo",

		groups: {
			account: "Account",
			preferences: "Preferences",
			budget: "Budget",
			categories: "Categories",
			data: "Data",
			security: "Security",
		},

		importData: "Import transactions",
		exportData: "Export data",
		recurringTransactions: "Recurring transactions",
		recurringTitle: "Recurring",
		biometricLock: "Biometric lock",
		pinLock: "PIN lock",
		changePassword: "Change password",
		password: "Password",
		passwordManagedBy: "Managed by {provider}",
		passwordManagedByOther: "Managed by your provider",
		providers: { google: "Google", facebook: "Facebook" },
		version: "Seichi · version {version}",
		signOut: "Sign out",
		deleteAccount: "Delete your account",

		preferences: {
			currency: "Currency",
			language: "Language",
			currencyHint: "Only the symbol changes: your amounts stay as you entered them, with no conversion.",
			currencyOption: "{name} ({symbol})",
			currencyHintNoDecimals: "This currency has no decimals: amounts with cents are shown rounded, and editing them means removing the cents.",
		},
		currencies: {
			EUR: "Euro",
			USD: "Dollar",
			GBP: "Pound",
			CHF: "Franc",
			JPY: "Yen",
		},
	},

	import: {
		title: "Import transactions",
		loadError: "Could not load your accounts and categories.",

		file: {
			drop: "Drag a CSV file",
			or: "or tap to choose one",
			hint: ".csv file with date, amount and description · 2 MB max",
			change: "Change file",
			accountLabel: "Statement account",
			accountHint: "which account this file belongs to",
			noAccounts: "You need at least one active account to import.",
			continue: "Continue",

			recognised: "{source} · {n}",
			sources: {
				trade_republic: "Trade Republic statement",
				generico: "Generic CSV",
			},
			brokerHint:
				"This is your Trade Republic statement: pick the account that stands for it, or create one. Not the account you transfer from.",

			newAccount: "New account",
			newAccountName: "Account name",
			create: "Create",
		},

		history: {
			title: "Previous imports",
			loadError: "Could not load your previous imports.",
			rows: { one: "{n} movement", other: "{n} movements" },
		},

		mapping: {
			title: "Which columns to use",
			hint: "The format wasn't recognised: point out where the date and amount are.",
			date: "Date",
			amount: "Amount",
			description: "Description",
			none: "none",
		},

		preview: {
			found: { one: "{n} movement found", other: "{n} movements found" },
			explain: "Decide by group: one choice applies to every row it contains.",
			rows: { one: "{n} row", other: "{n} rows" },
			tripTwins: {
				one: "{n} row looks already recorded in a trip.",
				other: "{n} rows look already recorded in a trip.",
			},
			skipTwins: {
				one: "Skip it: it would count twice",
				other: "Skip them: they would count twice",
			},
			tripTwin: "Already in a trip",
			more: { one: "+ {n} more row", other: "+ {n} more rows" },
			undecided: { one: "{n} group to decide", other: "{n} groups to decide" },
			becomes: "Movement type",
			category: "Category",
			noCategory: "none",
			counterpart: "Source account",
			counterpartOut: "Destination account",
			noDetail: "counterparty not stated",
			showRows: "Show rows",
			hideRows: "Hide rows",
			continue: "Continue",
		},

		groups: {
			acquisti: "Purchases and savings plans",
			vendite: "Sales",
			interessi: "Interest",
			dividendi: "Dividends",
			regalo: "Gifted shares",
			carta: "Card payments",
			imposte: "Taxes and duties",
			trasferimentoIn: "Money received",
			trasferimentoOut: "Money sent",
			senzaCassa: "Rows with no money movement",
			movimenti: "Movements",
			altro: "Unrecognised",
		},

		notes: {
			vendite:
				"They become divestments: the capital returns to the account without counting as income. As income they would inflate this month's flow.",
			senzaCassa:
				"Securities transfers and free receipts: no money moves, so they don't become transactions.",
			trasferimento: "Pick the other account, or the app can't tell where the money came from.",
			altro: "Unknown movement type: you decide what it becomes.",
		},

		targets: {
			ignora: "Don't import",
		},

		summary: {
			toImport: { one: "{n} movement to import", other: "{n} movements to import" },
			ignored: { one: "{n} row ignored", other: "{n} rows ignored" },
			unreadable: { one: "{n} unreadable row", other: "{n} unreadable rows" },
			tripTwinsSkipped: {
				one: "{n} row already in a trip, skipped",
				other: "{n} rows already in a trip, skipped",
			},
			tripTwins: {
				one: "{n} row looks already recorded in a trip",
				other: "{n} rows look already recorded in a trip",
			},
			confirm: "Import",
			importing: "Importing…",
		},

		done: {
			title: "Import complete",
			imported: { one: "{n} movement imported", other: "{n} movements imported" },
			skipped: { one: "{n} already there", other: "{n} already there" },
			nothing: "No new movements: they had all been imported already.",
			undo: "Undo the import",
			undoTitle: "Undo this import?",
			undoBody:
				"The movements written by this import will be deleted, including any edits made by hand afterwards.",
			undoConfirm: "Undo the import",
			undoCancel: "Keep",
			backToSettings: "Back to settings",
		},

		errors: {
			tooLarge: "The file is too large — 2 MB max",
			notCsv: "A .csv file is required",
			empty: "No readable movements in this file",
			unknownFormat: "Format not recognised",
			noAccount: "Choose the account this file belongs to",
			undecided: "Decide what to do with every group",
			badDecisions: "Invalid choices",
			transferNeedsAccount: "Pick the other account of the transfer",
			sameAccount: "The source and destination accounts must be different",
			badCategory: "The category doesn't match the chosen type",
			nothingToImport: "Nothing left to import",
		},
	},

	export: {
		title: "Export data",
		intro: "Download your movements as a CSV file, to open in Excel or a spreadsheet.",
		notBackup:
			"This is not a backup: receipts are left out (they are in the complete archive, further down), and to put data back into Seichi you go through Import transactions.",
		filters: "What to export",
		fields: {
			period: "Period",
			type: "Type",
			account: "Account",
			category: "Category",
		},
		download: "Download the CSV file",
		nothing: "There are no movements to export yet.",

		columns: {
			date: "Date",
			type: "Type",
			category: "Category",
			account: "Account",
			toAccount: "Destination account",
			amount: "Amount",
			notes: "Notes",
			attachments: "Receipts",
		},

		errors: {
			badFilter: "A filter wasn't valid: choose the filters again and try again.",
			failed: "The file could not be prepared. Please try again.",
		},

		archive: {
			title: "Complete archive",
			intro:
				"All your data in a ZIP file: profile, accounts, categories, movements, budgets with their history, recurring transactions, notifications, imports and the photos of your receipts.",
			notBackup: "It's for keeping them or taking them elsewhere: Seichi can't import it back.",
			receipts: {
				zero: "There are no receipts to include.",
				one: "Includes {n} receipt: it may take a few seconds.",
				other: "Includes {n} receipts: with many photos it may take a while.",
			},
			download: "Download the archive",
			errors: {
				tooLarge: "Your data exceeds the maximum size of a ZIP archive: it can't be prepared.",
			},
			files: {
				readme: "README.txt",
				transactionsCsv: "transactions.csv",
				receipts: "receipts",
				avatar: "profile-photo",
			},
			readme: {
				title: "Seichi — the archive of your data",
				generated: "Created on {date} at {time} (UTC).",
				intro:
					"It contains all the data you entered in Seichi. It's for keeping them or taking them to another app: it isn't a backup, and Seichi can't import it back.",
				filesHeading: "The files",
				files: {
					readme: "{file} — this file.",
					manifest:
						"manifest.json — the index for programs: when it was created, how many rows each table has, which receipts are included and which are missing.",
					csv: "{file} — your movements as a table, to open in Excel or a spreadsheet. It's the same file as «Export», over the whole period.",
					data: "data/*.json — one table per file, for programs. Fields keep their database names, in English, and every row has its id: the links between tables (account_id, category_id, transaction_id…) are rebuilt from there.",
					receipts:
						"{folder}/ — the photos of your receipts, one per file, with the date of the movement in the name. The «file» field of data/attachments.json says which movement each belongs to.",
					avatar: "{file} — your profile photo.",
				},
				tablesHeading: "The tables",
				tables: {
					profile:
						"data/profile.json — the profile: your choices (name, currency, language, theme…), the email address and the sign-in methods (email, Google…).",
					accounts: "data/accounts.json — the accounts, archived ones too, with the opening balance (initial_balance).",
					categories:
						"data/categories.json — the categories. Those of type «risparmio» (savings) with a target_amount are the goals.",
					transactions:
						"data/transactions.json — the movements: type, amount, date, account, destination account (to_account_id), category, notes, and the recurring rule or import they come from.",
					recurring_rules: "data/recurring_rules.json — the recurring transactions and their frequency.",
					budgets:
						"data/budgets.json — the budgets with their history: each row applies from valid_from onwards. An empty category_id is the overall budget.",
					notifications: "data/notifications.json — the notifications, with the facts that generated them (payload).",
					imports: "data/imports.json — the imports you made: the file, the source and the account.",
					attachments:
						"data/attachments.json — the receipts: which movement they belong to, the format and the file in the archive.",
					trips: "data/trips.json — the trips: name, dates and the suggested currency.",
					trip_people:
						"data/trip_people.json — who takes part in each trip. The row where is_me is true is you, and it has no name.",
					trip_expenses:
						"data/trip_expenses.json — each trip's expenses, repayments and cash exchanges: who paid, the original amount with its currency (original_amount, currency) and the amount in the profile's currency (amount).",
					trip_shares: "data/trip_shares.json — each person's share of each trip expense.",
					budget_plans: "data/budget_plans.json — spending plans: for a trip (trip_id) or for a month (month).",
					budget_plan_rows:
						"data/budget_plan_rows.json — the figures of each plan: side “soldi” is how much you want to spend, “voci” is a category's limit, per day when per_day is true.",
					trip_tasks: "data/trip_tasks.json — each trip's reminders: things to remember and gifts to bring.",
					trip_stops: "data/trip_stops.json — each trip's stops: place, dates, where you stay, how you get there (means and details), notes, and the point on the map with its country, for the ones you picked from the search.",
					trip_flights: "data/trip_flights.json — each trip's flights: from where to where, when you leave and when you land (local times, as on the ticket), number, notes, and the points on the map with their countries, for the ones you picked from the search.",
				},
				notesHeading: "How to read the numbers",
				notes: {
					amounts:
						"Amounts are always positive: the direction is given by the «type» field (spesa = expense, entrata = income, trasferimento = transfer…).",
					currency: "Amounts are in {currency}, the profile's currency. Seichi does not convert between currencies, except for trip expenses, which also keep the original amount.",
					dates:
						"The date of movements (date) is written without a time zone, as it is stored: read it as it is. created_at fields are in UTC.",
					balance:
						"An account's balance isn't stored: it's the opening balance, plus income and divestments, minus every other movement. A movement with a destination account adds its amount to that account.",
					budgets: "A budget row with an empty amount (null) means «from that period on, no budget».",
				},
				missingHeading: "What's missing",
				missing: {
					one: "{n} receipt couldn't be downloaded and isn't in the archive. Its id is below and in manifest.json: try downloading the archive again later.",
					other:
						"{n} receipts couldn't be downloaded and aren't in the archive. Their ids are below and in manifest.json: try downloading the archive again later.",
				},
				avatarMissing:
					"The profile photo couldn't be downloaded and isn't in the archive: try downloading the archive again later.",
			},
		},
	},
};
