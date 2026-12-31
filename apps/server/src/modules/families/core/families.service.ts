import {
  familyIdSchema,
  type UserId,
  type FamilyId,
} from '@dayweave/contracts/identifiers';
import {
  createFamilyRequestSchema,
  type CreateFamilyResponse,
  type FamilySummary,
} from '@dayweave/contracts';
import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { parseRequest } from '../../../common/parse-request.js';
import { FamilyUnitOfWork } from '../persistence/family-unit-of-work.js';

@Injectable()
export class FamiliesService {
  constructor(private readonly unitOfWork: FamilyUnitOfWork) {}

  listMyFamilies(userId: UserId): Promise<FamilySummary[]> {
    return this.queryFamilies(userId);
  }

  async getFamily(userId: UserId, familyId: unknown): Promise<FamilySummary> {
    const parsed = parseRequest(familyIdSchema, familyId);

    const [family] = await this.queryFamilies(userId, parsed);

    if (!family) {
      throw new NotFoundException();
    }

    return family;
  }

  private async queryFamilies(
    userId: UserId,
    familyId?: FamilyId,
  ): Promise<FamilySummary[]> {
    const result = await this.unitOfWork.families.findForActiveUser(
      userId,
      familyId,
    );

    if (result === null) {
      throw new ForbiddenException();
    }

    return result;
  }

  async createFamily(
    userId: UserId,
    input: unknown,
  ): Promise<CreateFamilyResponse> {
    const { name, displayName } = parseRequest(createFamilyRequestSchema, input);

    return this.unitOfWork.transaction(async (tx) => {
      const creator = await tx.users.findActiveForShare(userId);

      if (!creator) {
        throw new ForbiddenException();
      }

      const family = await tx.families.create(name);
      const owner = await tx.families.addOwner({
        familyId: family.id,
        userId: creator.id,
        displayName,
      });
      return { familyId: family.id, memberId: owner.id };
    });
  }
}
