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
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { FamilyUnitOfWork } from '../persistence/family-unit-of-work.js';

@Injectable()
export class FamiliesService {
  constructor(private readonly unitOfWork: FamilyUnitOfWork) {}

  listMyFamilies(userId: UserId): Promise<FamilySummary[]> {
    return this.queryFamilies(userId);
  }

  async getFamily(userId: UserId, familyId: unknown): Promise<FamilySummary> {
    const parsed = familyIdSchema.safeParse(familyId);

    if (!parsed.success) {
      throw new BadRequestException();
    }

    const [family] = await this.queryFamilies(userId, parsed.data);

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
    const parsed = createFamilyRequestSchema.safeParse(input);

    if (!parsed.success) {
      throw new BadRequestException();
    }

    const { name, displayName } = parsed.data;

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
