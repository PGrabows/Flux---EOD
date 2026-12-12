// Publiczne API formularzy wniosków Portalu ERP (trasa `erp-request-form`). Formularze
// konkretnych rodzajów (`<rodzaj>/`) korzystają z infrastruktury przez importy względne.
export {
  ERP_REQUEST_FORMS,
  type ErpRequestFormComponentProps,
  type ErpRequestFormDefinition,
  getErpRequestForm,
} from './registry'
