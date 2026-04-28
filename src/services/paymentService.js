// Payment gateway stubs. Real bKash/Nagad/SSLCommerz/Stripe integrations
// can be plugged in here without changing controller logic.
//
// All gateway functions return:
//   { success: boolean, providerRef?: string, raw?: object, error?: string }

const initiateBkashPayment = async (_paymentData) => {
  return {
    success: false,
    error: "bKash gateway not configured. Use manual payment flow.",
  };
};

const initiateNagadPayment = async (_paymentData) => {
  return {
    success: false,
    error: "Nagad gateway not configured. Use manual payment flow.",
  };
};

const initiateSSLCommerzPayment = async (_paymentData) => {
  return {
    success: false,
    error: "SSLCommerz gateway not configured. Use manual payment flow.",
  };
};

const initiateStripePayment = async (_paymentData) => {
  return {
    success: false,
    error: "Stripe gateway not configured. Use manual payment flow.",
  };
};

// Manual flow: the user submits proof and admin verifies.
// No external calls — controller persists Payment + pending Subscription.
const initiateManualPayment = async (paymentData) => {
  return {
    success: true,
    providerRef: paymentData.transactionId || null,
    raw: { mode: "manual" },
  };
};

const verifyPaymentSignature = async (_provider, _payload) => {
  // Webhook signature verification placeholder for future gateway integrations
  return { valid: false };
};

module.exports = {
  initiateBkashPayment,
  initiateNagadPayment,
  initiateSSLCommerzPayment,
  initiateStripePayment,
  initiateManualPayment,
  verifyPaymentSignature,
};
