import { Component, Suspense, useLayoutEffect, type ReactNode } from "react";
import { routes } from "@dayweave/workspace/routes";
import {
  DashboardLayout,
  FamilyInvitations,
  FamilyMembers,
  FamilyOverview,
  Login,
  OpeningWorkspace,
  RouteError,
  WorkspaceRoot,
  PersonalPage,
  SessionProvider,
} from "@dayweave/workspace";
import { Redirect, usePathname, useRouter } from "./navigation";

function Replace({ path }: { path: string }) {
  const router = useRouter();
  useLayoutEffect(() => router.replace(path), [router, path]);
  return <OpeningWorkspace />;
}

function Page() {
  const path = usePathname();

  if (path === routes.login) {
    return <Login />;
  }

  let page: ReactNode;

  if (path === routes.personal) {
    page = <PersonalPage />;
  } else if (path === routes.families || /^\/families\/[^/]+$/.test(path)) {
    page = <FamilyOverview />;
  } else if (/^\/families\/[^/]+\/members$/.test(path)) {
    page = <FamilyMembers />;
  } else if (/^\/families\/[^/]+\/invitations$/.test(path)) {
    page = <FamilyInvitations />;
  } else {
    return <Replace path={routes.families} />;
  }

  return <DashboardLayout>{page}</DashboardLayout>;
}

type Props = { path: string; children: ReactNode };
type State = { path: string; failure: Redirect | true | null };

class RouteBoundary extends Component<Props, State> {
  state: State = { path: this.props.path, failure: null };

  // 正常切换家庭时保留 FamilyNavigation 的待完成操作，只清除上一页的错误。
  static getDerivedStateFromProps({ path }: Props, state: State) {
    return path === state.path ? null : { path, failure: null };
  }

  static getDerivedStateFromError(error: unknown) {
    return { failure: error instanceof Redirect ? error : true };
  }

  render() {
    const { failure } = this.state;

    if (failure instanceof Redirect) {
      return <Replace path={failure.path} />;
    }

    if (failure) {
      return <RouteError retry={() => this.setState({ failure: null })} />;
    }

    return this.props.children;
  }
}

export function App() {
  const path = usePathname();
  return (
    <WorkspaceRoot>
      <SessionProvider>
        <RouteBoundary path={path}>
          <Suspense fallback={<OpeningWorkspace />}>
            <Page />
          </Suspense>
        </RouteBoundary>
      </SessionProvider>
    </WorkspaceRoot>
  );
}
