# Razorpay checkout and UPI

1. In the [Razorpay Dashboard](https://dashboard.razorpay.com/), switch to Test Mode and generate test API keys. Enable automatic capture and check UPI availability for the merchant account.
2. In the existing `backend/.env`, fill in `RAZORPAY_KEY_ID` (starts with `rzp_test_`) and `RAZORPAY_KEY_SECRET`. Keep secrets out of frontend files, chat and version control.
3. Create a test webhook in Razorpay. Use a public HTTPS endpoint forwarding to `/api/v1/payments/webhook` on the API. For local testing, forward just that path to port 4000. Razorpay cannot reach localhost directly. Preserve the raw POST body and Razorpay headers.
4. Choose a separate random webhook secret and set the same value in `RAZORPAY_WEBHOOK_SECRET`. Subscribe to `payment.captured`, `order.paid`, `payment.failed`, `refund.processed` and `refund.failed`.
5. Restart the API if it is not watching the environment file. Check that `http://localhost:4000/api/v1/payments/config` returns enabled. This indicates configuration presence only.
6. Open checkout with a cart and address. Try UPI and general checkout in test mode. Verify that a captured test payment becomes paid and creates a single order confirmation. Close another checkout and resume from Orders. Check webhook delivery in the dashboard.

Use a separate production deployment with live credentials and a live webhook after merchant activation and testing. Local development accepts test keys only.

[Razorpay Standard Checkout](https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps/) · [UPI](https://razorpay.com/docs/payments/payment-methods/upi/)
