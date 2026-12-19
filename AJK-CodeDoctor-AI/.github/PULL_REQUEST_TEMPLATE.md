## Summary
Describe the change and which analyzer or component is affected.

## Verification Checklist
- [ ] `php -l` passed on all modified PHP files
- [ ] `vendor/bin/phpunit` passed with new isolated fixture tests
- [ ] `vendor/bin/phpstan analyse app --level=6` passed
- [ ] No secrets, `.env` files, or scanned project data included
