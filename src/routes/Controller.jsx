import React, { Suspense } from 'react'
import { useSelector } from 'react-redux';
import SkeletonPage from '../components/UI_Primitives/skeleton/SkeletonPage';
import { Navigate, Route, Routes } from 'react-router-dom';
import Page404 from '../components/layout/404/Page404';
import env from '../config/env';



// Lazy
const Dashboard = React.lazy(() => import('../pages/controller/dashboard/Dashboard'))
const AreaList = React.lazy(() => import('../pages/controller/area-list/AreaList'))
const AppConfig = React.lazy(() => import('../pages/controller/app-config/AppConfig'))
const ServicePackages = React.lazy(() => import('../pages/controller/service-packages/ServicePackages'))
const ViewServicePackage = React.lazy(() => import('../pages/controller/view-service-package/ViewServicePackage'))
const ViewArea = React.lazy(() => import('../pages/controller/view-area/ViewArea'))
const ViewWorker = React.lazy(() => import('../pages/controller/view-worker/ViewWorker'))
const Customers = React.lazy(() => import('../pages/controller/customers/Customers'))
const CustomerMiniReport = React.lazy(() => import('../components/charts/customer-mini-report/CustomerMiniReport'))
const SearchCustomer = React.lazy(() => import('../components/modules/controller/search-customer/SearchCustomer'))
const FilterCustomer = React.lazy(() => import('../components/modules/controller/search-customer/FilterCustomer'))
const FormResources = React.lazy(() => import('../pages/controller/form-resources/FormResources'))
const ResourceStretcher = React.lazy(() => import('../pages/controller/form-resources/ResourceStretcher'))
const ServiceCategory = React.lazy(() => import('../pages/controller/service-category/ServiceCategory'))
const UpcomingServices = React.lazy(() => import('../pages/controller/upcoming/UpcomingServices'))
const RegisteredService = React.lazy(() => import('../pages/controller/registered/RegisteredService'))
const RegisteredView = React.lazy(() => import('../pages/controller/registered/RegisteredView'))
const RegisteredWorkflow = React.lazy(() => import('../pages/controller/registered/RegisteredWorkflow'))
const CompletedService = React.lazy(() => import('../pages/controller/completed/CompletedServices'))
const CustomerView = React.lazy(() => import('../pages/controller/customer-view/CustomerView'))
const AboutCustomer = React.lazy(() => import('../components/modules/controller/customer-view/AboutCustomer'))
const CustomerProductList = React.lazy(() => import('../components/modules/controller/customer-view/ProductList'))
const CustomerCallLogs = React.lazy(() => import('../components/modules/controller/customer-view/CallLogs'))
const ServiceJob = React.lazy(() => import('../pages/controller/service-job/ServiceJob'))
const CustomerProductView = React.lazy(() => import('../pages/controller/customer-product/CustomerProductView'))
const AboutCustomerProduct = React.lazy(() => import('../components/modules/controller/customer-product/AboutProduct'))
const CustomerProductSpares = React.lazy(() => import('../components/modules/controller/customer-product/SpareList'))
const CustomerProductEligibility = React.lazy(() => import('../components/modules/controller/customer-product/Eligibility'))
const CustomerProductServiceCardList = React.lazy(() => import('../components/modules/controller/customer-product/ServiceCardList'))
const CustomerProductPackageHistory = React.lazy(() => import('../components/modules/controller/customer-product/PackageHistory'))
const ServicePackageView = React.lazy(() => import('../pages/controller/service-package/ServicePackageView'))
const AboutProductPackage = React.lazy(() => import('../components/modules/controller/service-package/AboutPackage'))
const ServicesUnderProductPackage = React.lazy(() => import('../components/modules/controller/service-package/Services'))
const ProductPackageExtensions = React.lazy(() => import('../components/modules/controller/service-package/Extensions'))
const ProductPackageFeezeHistory = React.lazy(() => import('../components/modules/controller/service-package/FreezeHistory'))
const ProductLogInfo = React.lazy(() => import('../components/modules/controller/service-job/ProductLogInfo'))
const PurchaseLogInfo = React.lazy(() => import('../components/modules/controller/service-job/PurchaseLogInfo'))
const Subscriptions = React.lazy(() => import("../pages/controller/subscriptions/Subscriptions"))
const Notifications = React.lazy(() => import("../pages/controller/notifications/Notifications"))
const NotificationReport = React.lazy(() => import("../components/charts/notification/NotificationReport"))
const NotificationTable = React.lazy(() => import("../components/modules/controller/notifications/NotificationTable"))
const RunningKms = React.lazy(() => import("../pages/controller/running-kms/RunningKms"))
const TechnicianAnalytics = React.lazy(() => import("../pages/controller/technician-analytics/TechnicianAnalytics"))
const TechnicianProfileReport = React.lazy(() => import("../pages/controller/technician-analytics/TechnicianProfileReport"))
const EligibilityRules = React.lazy(() => import("../pages/controller/eligibility-rules/EligibilityRules"))
const CreateRule = React.lazy(() => import("../pages/controller/eligibility-rules/CreateRule"))
const EligibilityRuleView = React.lazy(() => import("../pages/controller/eligibility-rules/EligibilityRuleView"))
const ControllerLayout = React.lazy(() => import('../components/layout/controllerLayout/ControllerLayout'));
const ServiceCategoryView = React.lazy(() => import("../pages/controller/service-category/ServiceCategoryView"))
const PackageServiceCategoryView = React.lazy(() => import("../pages/controller/package-service-category/PackageServiceCategoryView"))
const ControllerMap = React.lazy(() => import('../pages/controller/map/ControllerMap'));
const PurifierServiceJobAbout = React.lazy(() => import('../pages/public/purifier-service-job/PurifierServiceJobAbout'))
const ServiceCardImageList = React.lazy(() => import('../pages/public/service-card-image-page/ServiceCardImageList'))








const Controller = () => {
    const { user } = useSelector((state) => state.user)
    const isAuthenticated = user?.allowed_origins?.some((k) => k.startsWith("service_c_"));



    return (
        <Suspense fallback={<SkeletonPage />}>
            <ControllerLayout>
                <Routes>
                    {/* Dashboard */}
                    <Route path="/" element={<Navigate to="/controller/home" replace />} />
                    <Route path='/home' element={<PrivateRoute element={<Dashboard />} isAuthenticated={isAuthenticated} />} />

                    {/* Services Map */}
                    <Route path='/map' element={<PrivateRoute element={<ControllerMap />} isAuthenticated={isAuthenticated} />} />

                    {/* Area */}
                    <Route path='/area-list' element={<PrivateRoute element={<AreaList />} isAuthenticated={isAuthenticated} />} />
                    <Route path='/area-list/worker/:worker_uuid' element={<PrivateRoute element={<ViewWorker />} isAuthenticated={isAuthenticated} />} />
                    <Route path='/area-list/:city_id' element={<PrivateRoute element={<ViewArea />} isAuthenticated={isAuthenticated} />} />


                    {/* Customer list */}
                    <Route path='/customers' element={<PrivateRoute element={<Customers />} isAuthenticated={isAuthenticated} />} >
                        <Route index element={<CustomerMiniReport />} />
                        <Route path="search" element={<SearchCustomer />} />
                        <Route path="filter" element={<FilterCustomer />} />
                    </Route>

                    <Route path='/customer/:customer_id' element={<PrivateRoute element={<CustomerView />} isAuthenticated={isAuthenticated} />} >
                        <Route index element={<AboutCustomer />} />
                        <Route path="about" index element={<AboutCustomer />} />
                        <Route path="products" element={<CustomerProductList />} />
                        <Route path="call-logs" element={<CustomerCallLogs />} />
                    </Route>

                    <Route path='/product/:product_id' element={<PrivateRoute element={<CustomerProductView />} isAuthenticated={isAuthenticated} />} >
                        <Route index element={<AboutCustomerProduct />} />
                        <Route path="about" index element={<AboutCustomerProduct />} />
                        <Route path="spares" element={<CustomerProductSpares />} />
                        <Route path="eligibility" element={<CustomerProductEligibility />} />
                        <Route path="service-cards" element={<CustomerProductServiceCardList />} />
                        <Route path="service-card-images" element={<ServiceCardImageList />} />
                        <Route path="package-history" element={<CustomerProductPackageHistory />} />
                    </Route>

                    <Route path='/service-package/:serial_number' element={<PrivateRoute element={<ServicePackageView />} isAuthenticated={isAuthenticated} />} >
                        <Route index element={<AboutProductPackage />} />
                        <Route path="about" index element={<AboutProductPackage />} />
                        <Route path="services" element={<ServicesUnderProductPackage />} />
                        <Route path="extensions" element={<ProductPackageExtensions />} />
                        <Route path="freeze-history" element={<ProductPackageFeezeHistory />} />
                    </Route>


                    {/* Upcoming Service */}
                    <Route path='/upcoming' element={<PrivateRoute element={<UpcomingServices />} isAuthenticated={isAuthenticated} />} />

                    {/* Registered */}
                    <Route path='/registered' element={<PrivateRoute element={<RegisteredService />} isAuthenticated={isAuthenticated} />} />
                    <Route path='/registered/:reg_no' element={<PrivateRoute element={<RegisteredView />} isAuthenticated={isAuthenticated} />} />
                    <Route path='/registered/:reg_no/workflow' element={<PrivateRoute element={<RegisteredWorkflow />} isAuthenticated={isAuthenticated} />} />

                    {/* Completed */}
                    <Route path='/completed' element={<PrivateRoute element={<CompletedService />} isAuthenticated={isAuthenticated} />} />
                    <Route path='/completed/service-job/:service_srl_no' element={<PrivateRoute element={<ServiceJob />} isAuthenticated={isAuthenticated} />} >
                        <Route index element={<ServiceJob />} />
                        <Route path="pl/:pl_product_id" element={<ProductLogInfo />} />
                        <Route path="pp/:pp_product_id" element={<PurchaseLogInfo />} />
                    </Route>
                    <Route path='/completed/service-job/v1.5/p/:service_srl_no/about' element={<PrivateRoute element={<PurifierServiceJobAbout />} isAuthenticated={isAuthenticated} />} />

                    {/* Subscriptions */}
                    <Route path='/subscriptions' element={<PrivateRoute element={<Subscriptions />} isAuthenticated={isAuthenticated} />} />

                    {/* Notifications */}
                    <Route path='/notifications' element={<PrivateRoute element={<Notifications />} isAuthenticated={isAuthenticated} />}>
                        <Route index element={<NotificationReport />} />
                        <Route path="list" element={<NotificationTable mode="all" />} />
                        <Route path="failed" element={<NotificationTable mode="failed" />} />
                        <Route path="pending" element={<NotificationTable mode="pending" />} />
                        <Route path="skipped" element={<NotificationTable mode="skipped" />} />
                    </Route>

                    {/* App Config */}
                    <Route path='/app-config' element={<PrivateRoute element={<AppConfig />} isAuthenticated={isAuthenticated} />} />

                    {/* Package */}
                    <Route path='/app-config/service-packages' element={<PrivateRoute element={<ServicePackages />} isAuthenticated={isAuthenticated} />} />
                    <Route path='/app-config/service-packages/:package_id' element={<PrivateRoute element={<ViewServicePackage />} isAuthenticated={isAuthenticated} />} />
                    <Route path='/app-config/service-packages/:package_id/service-category/:service_id' element={<PrivateRoute element={<PackageServiceCategoryView />} isAuthenticated={isAuthenticated} />} />

                    {/* Category */}
                    <Route path='/app-config/service-categories' element={<PrivateRoute element={<ServiceCategory />} isAuthenticated={isAuthenticated} />} />
                    <Route path='/app-config/service-categories/:category_id' element={<PrivateRoute element={<ServiceCategoryView />} isAuthenticated={isAuthenticated} />} />

                    {/* Form Resources */}
                    <Route path='/app-config/form-resources' element={<PrivateRoute element={<FormResources />} isAuthenticated={isAuthenticated} />} />
                    <Route path='/app-config/form-resources/:stretcher_model/:title' element={<PrivateRoute element={<ResourceStretcher />} isAuthenticated={isAuthenticated} />} />

                    {/* eligibility rules */}
                    <Route path='/app-config/eligibility-rules' element={<PrivateRoute element={<EligibilityRules />} isAuthenticated={isAuthenticated} />} />
                    <Route path='/app-config/eligibility-rules/new' element={<PrivateRoute element={<CreateRule />} isAuthenticated={isAuthenticated} />} />
                    <Route path='/app-config/eligibility-rule/:rule_uuid' element={<PrivateRoute element={<EligibilityRuleView />} isAuthenticated={isAuthenticated} />} />


                    {/* Running Kms */}
                    <Route path='/running-kms/:month' element={<PrivateRoute element={<RunningKms />} isAuthenticated={isAuthenticated} />} />

                    {/* Technician Analytics */}
                    <Route path='/technician-analytics' element={<PrivateRoute element={<TechnicianAnalytics />} isAuthenticated={isAuthenticated} />} />
                    <Route path='/technician-analytics/:technician_uuid' element={<PrivateRoute element={<TechnicianProfileReport />} isAuthenticated={isAuthenticated} />} />

                    {/* 404 */}
                    <Route path="/*" element={<Page404 />} />

                </Routes>
            </ControllerLayout>
        </Suspense>
    )
}

export default Controller



function PrivateRoute({ element, isAuthenticated }) {
    if (!isAuthenticated) {
        window.location.href = `${env.REDIRECT_URL}?page=home`;
        return null;
    }

    return element;
}

