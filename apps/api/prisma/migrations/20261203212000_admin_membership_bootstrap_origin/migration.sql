-- PostgreSQL enum expansion must commit before the new value is used in a constraint.
ALTER TYPE "AdminMembershipOrigin" ADD VALUE 'OPERATOR_BOOTSTRAP';
