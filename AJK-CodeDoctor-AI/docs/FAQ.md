# Frequently Asked Questions (FAQ)

**Does AJK CodeDoctor AI send my code to an AI API?**
No. v0.1.0 executes 100% locally using deterministic static analysis rules and requires no paid API key.

**Does it execute my PHP files or Composer scripts?**
Never. All files are inspected passively via tokenizing, `php -l` syntax checking, and static rules.

**Can I scan ordinary Core PHP projects without Laravel or Composer?**
Yes. Core PHP projects are supported natively.
